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
import { setTransport, bridgeFromTransport } from "./events/bus";
import { createTransportFromEnv, getTransportState, durableTransportRequested } from "./events/transport";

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
  flags.registered = true;
}

/**
 * Wire the optional distributed transport (P4). No-op unless NATS_URL is set. Best-effort: a
 * transport failure degrades to in-process only, never blocks boot. Idempotent.
 *
 * A10: when durable transport was REQUESTED (NATS_URL set) but did not connect,
 * we do NOT silently accept in-process fanout forever — the state is
 * observable via getTransportState() (readiness surfaces "durable_degraded")
 * and we RETRY init/reconnection on a bounded interval until it connects.
 */
export async function bootstrapTransport(db: Db): Promise<void> {
  if (flags.transportReady) return;
  flags.transportReady = true;
  try {
    const transport = await createTransportFromEnv();
    if (transport) {
      setTransport(transport);
      await bridgeFromTransport(db, transport);
      return;
    }
    // No transport. If durable was requested, this is a degraded state — retry.
    if (durableTransportRequested()) {
      console.error("[bootstrap] durable transport requested but not active; scheduling reconnect");
      scheduleTransportReconnect(db);
    }
  } catch (err) {
    flags.transportReady = false; // allow a later retry
    console.error("[bootstrap] transport init failed; in-process only:", err);
    if (durableTransportRequested()) scheduleTransportReconnect(db);
  }
}

let reconnectArmed = false;
/** Retry durable-transport init after an initial outage (A10). Bounded interval; unref'd. */
function scheduleTransportReconnect(db: Db): void {
  if (reconnectArmed) return;
  if (process.env.NODE_ENV === "test") return;
  reconnectArmed = true;
  const intervalMs = Math.max(10_000, Number(process.env.EVENTS_TRANSPORT_RECONNECT_MS ?? 30_000));
  const timer = setInterval(() => {
    void (async () => {
      if (getTransportState() === "durable_active") return; // already recovered
      try {
        const transport = await createTransportFromEnv();
        if (transport) {
          setTransport(transport);
          await bridgeFromTransport(db, transport);
          console.log("[bootstrap] durable transport reconnected");
        }
      } catch (err) {
        console.error("[bootstrap] durable transport reconnect attempt failed:", err);
      }
    })();
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
}
