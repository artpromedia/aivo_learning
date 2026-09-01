/**
 * @aivo/learning-analytics — AIVO Evidence Program analytics models (M1-M6).
 *
 * Pure, DB-agnostic, identity-free. Consumed by the web BFF server bindings
 * (which query the governed store, attach the pseudonymous keys and cohort
 * dimensions, and feed these functions) and by the operator evidence
 * dashboards. The learner-safe WIRE contract these models measure lives in
 * apps/web/src/lib/learner-analytics.ts; server-confirmed outcomes remain
 * authoritative over any client event.
 */
export * from "./cohorts.js";
export * from "./events.js";
export * from "./metrics.js";
export * from "./aggregate.js";
export * from "./scorecard.js";
export * from "./data-dictionary.js";
export * from "./privacy-inventory.js";
