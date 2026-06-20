/**
 * Wires domain engines into the event spine. Called once on first DB connect (and in tests).
 * The event bus is the spine of the living IEP, decision traces, and analytics egress —
 * engines subscribe here; nothing polls.
 */
import { registerIepEngine } from "./services/iep/engine";
import { registerAnalyticsEgress } from "./services/integrations/egress";

let registered = false;

export function bootstrapSubscribers(): void {
  if (registered) return;
  registerIepEngine();
  registerAnalyticsEgress();
  registered = true;
}
