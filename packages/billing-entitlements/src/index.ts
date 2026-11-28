/**
 * @aivo/billing-entitlements — the canonical tutor, subject, plan, usage,
 * and entitlement catalog.
 *
 * One source of truth shared by billing-svc, tutor-svc, learning-svc, the
 * web app, the mobile app, lesson generation, and marketing. Do not
 * duplicate tutor lists, subject mappings, plan definitions, or prices
 * anywhere else; change them here.
 *
 *   - tutors.ts    — the 14 tutors + SKUs
 *   - subjects.ts  — subjects + the subject↔tutor matrix (multi-domain aware)
 *   - plans.ts     — the 4 canonical plans + legacy normalization (grandfathering)
 *   - addons.ts    — independent per-learner add-ons (AIVO Focus); never PlanIds
 *   - usage.ts     — weekly pooled-allowance metering math
 *   - access.ts    — resolveLearnerTutorAccess (the shared policy function)
 *   - recommend.ts — deterministic upgrade recommendations
 *   - access.ts    — resolveLearnerTutorAccess (tutor/subject policy)
 *   - collaboration.ts — resolveLearnerCollaborationEntitlement (per-learner
 *                    care-team seat policy: parents/caregivers/therapists/teachers)
 *   - household-discount.ts — versioned graduated multi-learner discount policy
 *                    (price only; entitlements must never read it)
 *   - stored-plan.ts — how a stored plan row reaches the resolver (tenant-row
 *                    period-end expiry, status + enterprise-contract reading)
 *   - legacy.ts    — backwards-compatible SKU-level helpers
 *   - seat-rates.ts — per-seat monthly list rates for seat-priced plans
 *   - offers.ts    — versioned consumer offers: price, trial, seat caps,
 *                    Homework Helper and parent IEP report terms per version;
 *                    which version governs a learner's plan
 *   - homework-helper.ts — Homework Helper allowance (monthly, separate from
 *                    the weekly regular-learning pool)
 *   - parent-iep-report.ts — parent IEP report entitlement and period math
 */

export * from "./tutors.js";
export * from "./subjects.js";
export * from "./plans.js";
export * from "./addons.js";
export * from "./status.js";
export * from "./usage.js";
export * from "./selection.js";
export * from "./recommend.js";
export * from "./access.js";
export * from "./stored-plan.js";
export * from "./collaboration.js";
export * from "./household-discount.js";
export * from "./legacy.js";
export * from "./seat-rates.js";
export * from "./offers.js";
export * from "./homework-helper.js";
export {
  HOMEWORK_HELPER_EXTENDED_TIME_FACTOR,
  HOMEWORK_HELPER_MAX_TIME_FACTOR,
  homeworkHelperTimeFactor,
} from "./homework-helper.js";
export * from "./parent-iep-report.js";
