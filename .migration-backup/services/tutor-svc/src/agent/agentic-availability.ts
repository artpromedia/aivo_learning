/**
 * Agentic availability — operator rollout flag AND evidence gate.
 *
 * The agentic tutor surface (routes/agentSession.ts) is available ONLY when
 * BOTH layers agree:
 *
 *   1. OPERATOR ROLLOUT LAYER — the canonical manifest flag
 *      `tutorAgenticMode` (env AIVO_FEATURE_TUTOR_AGENTIC_MODE, defined in
 *      packages/feature-flags enterprise-flags.ts, default OFF). This is the
 *      operator's staged-rollout switch: flipping it OFF withdraws the
 *      agentic surface everywhere, instantly, without touching the evidence
 *      machinery.
 *
 *   2. EVIDENCE GATE (PR3-P1-05) — `agenticGate()` in eval-gate.ts:
 *      TUTOR_AGENTIC_ENABLED=1 plus a current, sha-verified, live-model v3
 *      scorecard bound to this build. The rollout flag can only WITHHOLD
 *      the surface; turning it on can NEVER substitute for the gate — the
 *      gate is load-bearing and is always consulted after the flag.
 *
 * ADR 0003 (§Coach): the agentic path enters SERVER-SIDE behind the
 * lesson-shell/session routes. `resolveAgenticAvailability()` is the single
 * capability decision the deterministic plan route uses to advertise the
 * agent session endpoint to lesson shells (see routes/tutorSession.ts), so
 * no client ever hardcodes — or decides — the agentic path.
 */
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { agenticGate, type AgenticGateDecision } from "./eval-gate.js";

/** Base path of the agentic session surface (routes/agentSession.ts):
 *  POST {route}/open, {route}/:sessionId/turn, {route}/:sessionId/close. */
export const AGENT_SESSION_ROUTE = "/api/tutor/agent/session";

/** Operator-readable reason used when the rollout flag withholds the
 *  surface (distinct from every eval-gate reason, so operators can tell
 *  "flag off" apart from "evidence missing/stale" at a glance). */
export const TUTOR_AGENTIC_FLAG_OFF_REASON =
  "tutorAgenticMode flag off (set AIVO_FEATURE_TUTOR_AGENTIC_MODE to roll the agentic surface out)";

export interface AgenticAvailability {
  /** True only when the rollout flag is ON and the evidence gate passes. */
  available: boolean;
  /** The manifest flag by itself (rollout layer only). */
  flagOn: boolean;
  /** The evidence-gate decision. Null when the flag already withheld the
   *  surface — the gate still can never be bypassed, it just was not the
   *  deciding layer. */
  gate: AgenticGateDecision | null;
  /** Operator-readable reason for the current decision. */
  reason: string;
}

/** Rollout layer only: is the canonical manifest flag `tutorAgenticMode`
 *  (env AIVO_FEATURE_TUTOR_AGENTIC_MODE) on? Resolved per call so tests and
 *  hot-reconfigured pods see the live environment, not an import-time
 *  snapshot. */
export function tutorAgenticModeFlagOn(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const flags = resolveEnterpriseFlags(env);
  return flags.tutorAgenticMode;
}

/**
 * Combined capability decision: manifest rollout flag AND evidence gate.
 * Fail-closed on both layers; the flag is checked first only to give the
 * distinct operator-readable reason — it carries no authority to enable.
 */
export function resolveAgenticAvailability(
  env: Record<string, string | undefined> = process.env,
): AgenticAvailability {
  if (!tutorAgenticModeFlagOn(env)) {
    return {
      available: false,
      flagOn: false,
      gate: null,
      reason: TUTOR_AGENTIC_FLAG_OFF_REASON,
    };
  }
  const gate = agenticGate();
  return { available: gate.enabled, flagOn: true, gate, reason: gate.reason };
}
