/**
 * In-process scheduler for AIVO Pad refund reconciliation (B05).
 *
 * Every tick resolves refunds that have waited on provider truth for at
 * least PAD_REFUND_RECONCILE_MIN_AGE_MS (default 2 min): requested-but-
 * unrecorded (crash or DB failure after the PSP call), provider-pending, and
 * reconciling (timeouts). Distributed safety does not depend on this module:
 * each operation is leased in the database (reconcilePadDepositRefund), so
 * several pods ticking at once act on different rows or skip.
 *
 * PAD_REFUND_RECONCILER=off disables it; PAD_REFUND_RECONCILE_INTERVAL_MS sets
 * the interval (default 5 min, floor 30 s). Never armed under NODE_ENV=test.
 */
import type { Db } from "../../db/client";
import { positiveIntEnv } from "../safety/delivery";
import { reconcileStalePadDepositRefunds, type PadReconcileSweepResult } from "./pad-deposit-refunds";

interface ReconcilerState {
  inFlight: Promise<PadReconcileSweepResult> | null;
  armed: boolean;
  timer: ReturnType<typeof setInterval> | null;
}

const state: ReconcilerState = ((globalThis as { __aivoPadRefundReconciler?: ReconcilerState }).__aivoPadRefundReconciler ??= {
  inFlight: null,
  armed: false,
  timer: null,
});

export async function runPadRefundReconcilePass(db: Db): Promise<PadReconcileSweepResult | null> {
  if (state.inFlight) return null;
  const pass = reconcileStalePadDepositRefunds(db, {
    minAgeMs: positiveIntEnv("PAD_REFUND_RECONCILE_MIN_AGE_MS", 120_000),
    limit: 25,
  });
  state.inFlight = pass;
  try {
    const result = await pass;
    if (result.examined > 0) console.log("[pad-refund-reconciler] pass", JSON.stringify(result));
    return result;
  } catch (err) {
    console.error("[pad-refund-reconciler] pass failed:", err);
    return null;
  } finally {
    if (state.inFlight === pass) state.inFlight = null;
  }
}

export function registerPadRefundReconciler(getDb: () => Promise<Db>): void {
  if (state.armed) return;
  if ((process.env.PAD_REFUND_RECONCILER ?? "on").toLowerCase() === "off") return;
  if (process.env.NODE_ENV === "test") return;
  state.armed = true;
  const intervalMs = Math.max(30_000, positiveIntEnv("PAD_REFUND_RECONCILE_INTERVAL_MS", 300_000));
  const timer = setInterval(() => {
    void (async () => {
      try {
        await runPadRefundReconcilePass(await getDb());
      } catch (err) {
        console.error("[pad-refund-reconciler] tick failed:", err);
      }
    })();
  }, intervalMs);
  state.timer = timer;
  if (typeof timer.unref === "function") timer.unref();
}
