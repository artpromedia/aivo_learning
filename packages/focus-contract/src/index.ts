/**
 * @aivo/focus-contract — the ONE shared AIVO Focus domain contract.
 *
 *   - capability.ts  — 8 verified platform capabilities + truth matrix rules
 *   - session.ts     — the cross-platform Focus session state machine
 *   - entitlement.ts — add-on lifecycle statuses + 20 display states + resolver result
 *   - policy.ts      — consumer/managed Focus policy fields + sync envelope
 *   - protocol.ts    — device⇄server protocol v2 (idempotent, out-of-order safe)
 *   - commands.ts    — truthful device-command lifecycle + MDM providers
 *   - release.ts     — adult release roles/methods + remote release lifecycle
 *   - pairing.ts     — learner-device pairing states + code parameters
 *   - analytics.ts   — focus_* analytics + focus.* domain event names
 *
 * UI claims ("Device locked", tier labels), DB states, and wire payloads
 * must come from these enums — never ad-hoc strings (status-string lint is
 * bound to them).
 */

export * from "./capability.js";
export * from "./session.js";
export * from "./entitlement.js";
export * from "./policy.js";
export * from "./protocol.js";
export * from "./commands.js";
export * from "./release.js";
export * from "./pairing.js";
export * from "./analytics.js";
