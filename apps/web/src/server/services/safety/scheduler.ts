/**
 * Safety-delivery scheduler (C09).
 *
 * Child-safety alerts get their OWN scheduling, isolated from the IEP /
 * assessment worker: a hung or throwing assessment job, a saga that will not
 * resume, a generation retry that explodes — none of it may delay a due
 * safety row. Two guarantees, each on its own layer:
 *
 *  - LOCAL: at most one drain pass runs in this process at a time. An
 *    interval tick (or the IEP worker pass, which also calls in here) that
 *    finds a pass in flight returns `overlap` and does nothing. This is a
 *    process-local optimisation only — it never replaces the database claim.
 *  - DISTRIBUTED: every row is still claimed atomically in the database
 *    (services/safety/delivery.ts), so several processes draining at once
 *    each send a different row and none sends the same row twice.
 *
 * `registerSafetyDeliveryScheduler` arms a guarded interval on server
 * bootstrap (disable with SAFETY_DELIVERY_SCHEDULER=off; interval via
 * SAFETY_DELIVERY_INTERVAL_MS, default 15s, floor 5s). Independent of
 * IEP_WORKER so switching the IEP worker off does not switch safety off.
 */
import type { Db } from "../../db/client";
import { deliverDueSafetyNotifications, positiveIntEnv, type DrainOptions, type DrainResult } from "./delivery";

export type SafetyPassOutcome =
  | { ran: true; result: DrainResult }
  | { ran: false; reason: "overlap" }
  | { ran: false; reason: "error"; error: string };

interface SchedulerState {
  inFlight: Promise<DrainResult> | null;
  armed: boolean;
  timer: ReturnType<typeof setInterval> | null;
}

// Process-wide (globalThis) for the same reason as the db singleton: next
// dev can instantiate several copies of this module.
const state: SchedulerState = ((globalThis as { __aivoSafetyScheduler?: SchedulerState }).__aivoSafetyScheduler ??= {
  inFlight: null,
  armed: false,
  timer: null,
});

/**
 * Run ONE drain pass unless one is already running in this process. Errors
 * are contained here (returned, logged), never thrown into a caller's loop,
 * so a scheduler tick or a worker pass cannot be taken down by the channel.
 */
export async function runSafetyDeliveryPass(db: Db, opts: DrainOptions = {}): Promise<SafetyPassOutcome> {
  if (state.inFlight) return { ran: false, reason: "overlap" };
  const pass = deliverDueSafetyNotifications(db, opts);
  state.inFlight = pass;
  try {
    const result = await pass;
    return { ran: true, result };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[safety-delivery] pass failed:", err);
    return { ran: false, reason: "error", error };
  } finally {
    if (state.inFlight === pass) state.inFlight = null;
  }
}

/** Whether a pass is in flight in this process (tests + ops readiness). */
export function isSafetyDeliveryPassInFlight(): boolean {
  return state.inFlight !== null;
}

/** Arm the interval once per process. No-op when SAFETY_DELIVERY_SCHEDULER=off or in tests. */
export function registerSafetyDeliveryScheduler(getDb: () => Promise<Db>): void {
  if (state.armed) return;
  if ((process.env.SAFETY_DELIVERY_SCHEDULER ?? "on").toLowerCase() === "off") return;
  if (process.env.NODE_ENV === "test") return;
  state.armed = true;
  // A malformed value falls back to the default: NaN here would tick every ~1ms.
  const intervalMs = Math.max(5_000, positiveIntEnv("SAFETY_DELIVERY_INTERVAL_MS", 15_000));
  const timer = setInterval(() => {
    void (async () => {
      try {
        const db = await getDb();
        await runSafetyDeliveryPass(db, { limit: 100 });
      } catch (err) {
        console.error("[safety-delivery] tick failed:", err);
      }
    })();
  }, intervalMs);
  state.timer = timer;
  // Never keep the process alive solely for the scheduler.
  if (typeof timer.unref === "function") timer.unref();
}

/** Test hook: forget the armed interval and any in-flight marker. */
export function _resetSafetySchedulerForTests(): void {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
  state.armed = false;
  state.inFlight = null;
}
