/**
 * Focus analytics vocabulary (Phase 22, design doc 10). Every event is
 * `focus_*` snake_case; payloads carry opaque ids only — never Family
 * Controls tokens, selected app identities, or learner content.
 */

export const FOCUS_ANALYTICS_EVENTS = [
  "focus_card_viewed",
  "focus_checkout_started",
  "focus_purchase_completed",
  "focus_restore_completed",
  "focus_subscription_lifecycle",
  "focus_device_pairing",
  "focus_setup_started",
  "focus_authorization_result",
  "focus_setup_test",
  "focus_session_started",
  "focus_capability_used",
  "focus_protection_degraded",
  "focus_session_completed",
  "focus_session_released",
  "focus_native_release_failure",
  "focus_max_duration_release",
  "focus_remote_release_latency",
  "focus_entitlement_mismatch",
  "focus_policy_checksum_error",
  "focus_device_recovery",
  "focus_ios_extension_failure",
  "focus_android_lock_mode_observed",
  "focus_aivoos_failure",
  "focus_store_reconciliation",
] as const;

export type FocusAnalyticsEvent = (typeof FOCUS_ANALYTICS_EVENTS)[number];

export function isFocusAnalyticsEvent(value: string): value is FocusAnalyticsEvent {
  return (FOCUS_ANALYTICS_EVENTS as readonly string[]).includes(value);
}

/**
 * Domain event names on the server event spine (dot.namespaced, matching
 * the existing `tutor.addon.*` / `billing.plan.*` precedents).
 */
export const FOCUS_DOMAIN_EVENTS = {
  addonActivated: "focus.addon.activated",
  addonDeactivated: "focus.addon.deactivated",
  addonLifecycleChanged: "focus.addon.lifecycle_changed",
  sessionStarted: "focus.session.started",
  sessionSettled: "focus.session.settled",
  deviceLinked: "focus.device.linked",
  deviceRemoved: "focus.device.removed",
  releaseRequested: "focus.release.requested",
  releaseVerified: "focus.release.verified",
} as const;
