/**
 * Living-IEP dynamic-update engine — ADR 0010 adapter.
 *
 * The original PROMPT-1 engine consumed probe signals and wrote `iep_proposals`
 * rows whose N-of-M vote AUTO-APPLIED a goal-target change. That path is
 * retired: signals now flow into the Main Brain recommendation engine
 * (services/iep/recommendations.ts), which produces TYPED-PATCH proposals that
 * route through the policy-enforced approval chain and the atomic apply saga.
 * Nothing auto-applies, and an active IEP is never mutated in place.
 *
 * `registerIepEngine` is kept as the stable bootstrap/test entry point and now
 * wires the full replacement pipeline (readiness → generation → recommendations).
 */
import { registerReadinessEngine } from "./readiness";
import { registerGenerationOrchestrator } from "./orchestrator";
import { registerRecommendationEngine } from "./recommendations";
import { registerIepMetrics } from "./metrics";

/** Wire the IEP engines into the event spine. Idempotent-safe to call once at bootstrap. */
export function registerIepEngine(): void {
  registerReadinessEngine();
  registerGenerationOrchestrator();
  registerRecommendationEngine();
  registerIepMetrics();
}
