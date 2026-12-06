/**
 * Wires domain engines into the event spine. Called once on first DB connect (and in tests).
 * The event bus is the spine of the living IEP, decision traces, and analytics egress —
 * engines subscribe here; nothing polls.
 */
import type { Db } from "./db/client";
import { registerIepEngine } from "./services/iep/engine";
import { registerIepWorker } from "./services/iep/worker";
import { registerProgressSync } from "./services/iep/progressSync";
import { registerAnalyticsEgress } from "./services/integrations/egress";
import { registerSafetyNotifier } from "./services/safety/notify";
import { registerBaselineCompletedConsumer } from "./services/assessment/baselineEvents";
import { registerBrainClonedConsumer } from "./services/brain/cloneEvents";
import { registerHomeworkMasteryConsumer } from "./services/homework/homeworkEvents";
import { registerTutorAddonConsumer } from "./services/billing/tutorAddons";
import { registerFocusAddonConsumer } from "./services/billing/focusAddons";
import { registerFocusAddonEventPoller } from "./services/billing/focusAddonProjector";
import { registerLearnerPlanConsumer } from "./services/billing/learnerPlans";
import { registerConsentGovernanceForwarder } from "./services/compliance/consentForwarding";
import { registerPadRefundReconciler } from "./services/marketing/pad-refund-reconciler";
import { registerReadingMasteryRecheckListener } from "./services/special-needs/recheck";
import { setTransport, bridgeFromTransport, drainEventOutbox, getActiveTransport } from "./events/bus";
import { recoverRetryableClaims, reconcileUnclaimedEvents } from "./events/durable";
import {
  createTransportFromEnv,
  getTransportState,
  durableTransportRequested,
  markTransportBound,
  markTransportConnection,
  markTransportFailure,
  transportMeetsContract,
} from "./events/transport";

// Process-wide flags (globalThis): the bus is process-wide too, so a second
// module copy running bootstrap would double-register every subscriber.
const flags = ((globalThis as {
  __aivoWebBootstrap?: { registered: boolean; transportReady: boolean };
}).__aivoWebBootstrap ??= { registered: false, transportReady: false });

export function bootstrapSubscribers(): void {
  if (flags.registered) return;
  registerIepEngine();
  // ADR 0010 — queue worker: notification delivery, generation retries,
  // recommendation expiry, saga resume, assessment-outbox drain.
  registerIepWorker(async () => (await import("./db/client")).getDb());
  registerProgressSync();
  registerAnalyticsEgress();
  registerSafetyNotifier();
  registerBaselineCompletedConsumer();
  registerBrainClonedConsumer();
  registerHomeworkMasteryConsumer();
  registerTutorAddonConsumer();
  registerFocusAddonConsumer();
  // Billing→web projector bridge (Phase 19): pulls Apple/Google/contract
  // Focus add-on lifecycles from billing-svc's internal poll API into the
  // same focus_addon_entitlements projection (guarded interval, no-op when
  // BILLING_SVC_URL/INTERNAL_SERVICE_TOKEN are unset; FOCUS_ADDON_POLLER=off).
  registerFocusAddonEventPoller(async () => (await import("./db/client")).getDb());
  registerLearnerPlanConsumer();
  registerConsentGovernanceForwarder();
  // B05: resolve AIVO Pad deposit refunds still waiting on provider truth
  // (leased per operation; PAD_REFUND_RECONCILER=off disables).
  registerPadRefundReconciler(async () => (await import("./db/client")).getDb());
  // WEB-DB-02 (CS2 / AG1): clear legacy special-needs reading mastery re-checks
  // when genuine measured reading evidence arrives.
  registerReadingMasteryRecheckListener();
  flags.registered = true;
}

/**
 * Wire the optional distributed transport (P4). No-op unless NATS_URL is set. Idempotent.
 *
 * A10/C10: the REQUIRED contract (NATS_URL → core NATS; NATS_JETSTREAM=on → JetStream) is
 * modelled separately from the connection. `durable_active` is declared only after every
 * subscription bound on the required contract (markTransportBound); a Core-NATS fallback under a
 * JetStream requirement stays `durable_degraded` and readiness refuses. Later disconnection /
 * reconnection is tracked through the transport's watch hook. Once the contract is active the
 * committed outbox (event_log rows the broker never acknowledged — outage, crash, restart) is
 * drained, and a periodic recovery cycle keeps draining it and re-running retryable consumer
 * claims. Init failure never blocks boot: it is recorded in status and retried on an interval.
 */
export async function bootstrapTransport(db: Db): Promise<void> {
  if (flags.transportReady) return;
  flags.transportReady = true;
  try {
    await connectAndBindTransport(db);
  } catch (err) {
    flags.transportReady = false; // allow a later retry
    markTransportFailure(err);
    console.error("[bootstrap] transport init failed; in-process only:", err);
  }
  if (durableTransportRequested() && !transportMeetsContract()) {
    console.error(`[bootstrap] durable transport requested but not active (${getTransportState()}); scheduling reconnect`);
    scheduleTransportReconnect(db);
  }
  // Claim recovery matters in every mode (a lease lost to a crash is not
  // transport-specific); the outbox drain inside it is a no-op in-process.
  scheduleEventRecovery(db);
}

/**
 * One connect → bind → activate → drain pass. Throws when the transport connected but a
 * subscription could not be bound (the status is left non-active either way).
 */
async function connectAndBindTransport(db: Db): Promise<void> {
  const transport = await createTransportFromEnv();
  if (!transport) return;
  const previous = getActiveTransport();
  setTransport(transport);
  if (previous && previous !== transport) {
    void previous.close().catch((err: unknown) => console.error("[bootstrap] closing replaced transport failed:", err));
  }
  transport.watch?.((event) => {
    // Only the ACTIVE transport reports. A replaced connection (a Core-NATS fallback
    // superseded by a JetStream reconnect, or a transport whose bind failed) still emits
    // `closed` once its drain completes — typically AFTER the replacement bound; letting it
    // through would flip the freshly bound transport to durable_degraded and re-trigger the
    // reconnect every tick (readiness flapping 200/503 forever).
    if (getActiveTransport() !== transport) {
      console.error(`[bootstrap] ignoring ${event.type} from a replaced event transport (${transport.name})`);
      return;
    }
    const status = markTransportConnection(event);
    console.error(`[bootstrap] event transport ${event.type}${event.detail ? ` (${event.detail})` : ""} → ${status.state}`);
    if (event.type === "closed" && durableTransportRequested()) scheduleTransportReconnect(db);
  });
  const bind = await bridgeFromTransport(db, transport);
  const status = markTransportBound(bind.bound, bind.expected);
  if (status.meetsContract) {
    const drained = await drainEventOutbox(db);
    console.log(
      `[bootstrap] durable transport active (${status.active}); outbox drain: ${drained.published} published, ${drained.failed} failed`,
    );
  } else {
    console.error(`[bootstrap] durable transport NOT active: ${status.state}${status.lastError ? ` — ${status.lastError}` : ""}`);
  }
}

/**
 * One recovery cycle: drain the committed outbox, re-run retryable consumer claims, then
 * reconcile registered consumers against the spine (events whose claim could not even be
 * recorded). Exported for tests + ops.
 */
export async function runEventRecoveryCycle(
  db: Db,
  options: { retryStuck?: boolean } = {},
): Promise<{
  outbox: Awaited<ReturnType<typeof drainEventOutbox>>;
  claims: Awaited<ReturnType<typeof recoverRetryableClaims>>;
  unclaimed: Awaited<ReturnType<typeof reconcileUnclaimedEvents>>;
}> {
  const outbox = await drainEventOutbox(db, { retryStuck: options.retryStuck });
  const claims = await recoverRetryableClaims(db);
  const unclaimed = await reconcileUnclaimedEvents(db);
  return { outbox, claims, unclaimed };
}

let reconnectArmed = false;
/**
 * A reconnect attempt currently running. The interval floor (10 s) is shorter
 * than the nats client's default connect timeout (20 s): without this guard a
 * hung broker makes tick N+1 start a second connect while tick N is still
 * connecting, both bind, each closes the other's connection, and the status
 * flaps active → binding → active (readiness 503s in between). One attempt at
 * a time; a tick that finds one in flight is skipped.
 */
let reconnectInFlight = false;
/** Retry durable-transport init after an initial outage (A10). Bounded interval; unref'd. */
function scheduleTransportReconnect(db: Db): void {
  if (reconnectArmed) return;
  if (process.env.NODE_ENV === "test") return;
  reconnectArmed = true;
  const intervalMs = Math.max(10_000, Number(process.env.EVENTS_TRANSPORT_RECONNECT_MS ?? 30_000));
  const timer = setInterval(() => {
    void (async () => {
      if (transportMeetsContract()) return; // already recovered
      // A transient drop is reconnected by the nats client itself; only a
      // failed/degraded/closed transport needs a fresh connect + bind.
      if (getTransportState() === "durable_disconnected") return;
      if (reconnectInFlight) {
        console.error("[bootstrap] durable transport reconnect still in flight; skipping this tick");
        return;
      }
      reconnectInFlight = true;
      try {
        await connectAndBindTransport(db);
        if (transportMeetsContract()) console.log("[bootstrap] durable transport reconnected and bound");
      } catch (err) {
        markTransportFailure(err);
        console.error("[bootstrap] durable transport reconnect attempt failed:", err);
      } finally {
        reconnectInFlight = false;
      }
    })();
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
}

let recoveryArmed = false;
/**
 * Periodic outbox drain + claim recovery (C10): events committed during a broker outage and
 * consumer work whose lease was lost are re-driven without waiting for a restart. Never keeps
 * the process alive (unref). EVENTS_RECOVERY_CYCLE=off disables it (incident escape hatch).
 */
function scheduleEventRecovery(db: Db): void {
  if (recoveryArmed) return;
  if (process.env.NODE_ENV === "test") return;
  if ((process.env.EVENTS_RECOVERY_CYCLE ?? "on").toLowerCase() === "off") return;
  recoveryArmed = true;
  const intervalMs = Math.max(5_000, Number(process.env.EVENTS_RECOVERY_INTERVAL_MS ?? 30_000));
  // Outbox rows past the attempt cap (`stuck`) are left out of the normal
  // scan so they cannot starve newer rows; they get one more chance every
  // EVENTS_OUTBOX_STUCK_RETRY_EVERY cycles (default 20 ≈ 10 min at 30 s).
  const stuckRetryEvery = Math.max(1, Number(process.env.EVENTS_OUTBOX_STUCK_RETRY_EVERY ?? 20));
  let cycle = 0;
  const timer = setInterval(() => {
    cycle += 1;
    void runEventRecoveryCycle(db, { retryStuck: cycle % stuckRetryEvery === 0 })
      .then((r) => {
        if (r.outbox.stuck) {
          console.error(
            `[bootstrap] event recovery: ${r.outbox.stuck} outbox row(s) STUCK past the publish attempt cap (still pending; retried every ${stuckRetryEvery} cycles — inspect event_log.last_publish_error)`,
          );
        }
        if (r.outbox.published || r.outbox.failed || r.claims.scanned || r.unclaimed.scanned) {
          console.log(
            `[bootstrap] event recovery: outbox ${r.outbox.published} published/${r.outbox.failed} failed/${r.outbox.skipped} skipped/${r.outbox.stuck} stuck; ` +
              `claims ${r.claims.processed} processed/${r.claims.deadLettered} dead-lettered/${r.claims.retryable} retryable; ` +
              `unclaimed ${r.unclaimed.scanned} found/${r.unclaimed.processed} processed`,
          );
        }
      })
      .catch((err: unknown) => console.error("[bootstrap] event recovery cycle failed:", err));
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
}
