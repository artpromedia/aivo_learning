/**
 * Bridge: activation ring events → the first-party funnel pipeline.
 *
 * The ring (features/activation-v2/analytics/events.ts) is the code-owned,
 * PII-free record the flow already emits; this module maps it onto the
 * closed funnel vocabulary (@/lib/product-analytics) and enqueues through
 * the bounded client. The mapping is DOCUMENTED here and only here, so
 * "which ring event feeds which funnel step" has one answer.
 *
 * Ring payloads carry no child-sensitive data by construction (closed
 * union), and the mapping FORWARDS only vocabulary-checked properties —
 * anything else is dropped on the floor, never transmitted.
 */
import type { ActivationEvent } from "@mobile/features/activation-v2/analytics/events";
import { recordActivationCompleted, trackFunnelEvent } from "./productAnalytics.ts";

export function bridgeActivationEvent(e: ActivationEvent): void {
  const d = e.data;
  switch (e.name) {
    case "activation_step_viewed":
      if (d.step === "welcome") trackFunnelEvent("welcome_viewed");
      else if (d.step === "coppa") trackFunnelEvent("consent_viewed");
      else if (d.step === "learnerBasics") trackFunnelEvent("learner_quick_start_started");
      return;
    case "activation_step_completed":
      // The C-phase completes only with a created learner behind it.
      if (d.step === "learnerBasics") trackFunnelEvent("learner_created");
      return;
    case "activation_consent_granted":
      trackFunnelEvent("consent_granted");
      return;
    case "activation_consent_declined":
      trackFunnelEvent("consent_declined", d.stage ? { step: d.stage } : {});
      return;
    case "activation_snapshot_answered":
      if (d.questionIndex === 0) trackFunnelEvent("parent_snapshot_started");
      if (d.questionIndex === 5) trackFunnelEvent("parent_snapshot_completed");
      return;
    case "activation_preview_result":
      if (d.status === "ready") trackFunnelEvent("starter_profile_viewed");
      return;
    case "activation_plan_viewed":
      trackFunnelEvent("plan_viewed");
      return;
    case "activation_plan_resolved": {
      const props: Record<string, string> = {};
      if (d.plan) props.plan = d.plan;
      if (d.rail) props.rail = d.rail;
      if (d.outcome === "confirmed") {
        trackFunnelEvent("plan_selected", props);
        if (d.plan === "free") trackFunnelEvent("free_selected", props);
      }
      return;
    }
    case "activation_handoff_started":
      trackFunnelEvent("first_activity_started");
      return;
    case "activation_first_session_done":
      if (d.skipped === false) trackFunnelEvent("first_activity_completed");
      // Activation is complete at first-session done OR the explicit skip —
      // both land the parent on the checklist home (ANALYTICS.md).
      trackFunnelEvent("activation_completed");
      void recordActivationCompleted();
      return;
    case "activation_resumed":
      trackFunnelEvent("onboarding_resumed", d.step ? { step: d.step } : {});
      return;
    default:
      return; // gate results, duplicates, blocks — ring-only, not funnel
  }
}
