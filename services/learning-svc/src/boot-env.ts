import type { BootEnvContract } from "@aivo/security";
import {
  INSTRUCTION_CONTRACT_ENFORCEMENT_ENV,
  validateInstructionContractEnforcementValue,
} from "./services/instruction-contract-enforcement.js";
import { DRAFT_CONCEPT_CONTENT_ENV } from "./services/concepts/registry.js";
import { DRAFT_EXPLANATION_CONTENT_ENV } from "./services/lesson-explanations.js";
import { EXPLAINER_RENDER_DAILY_CAP_ENV, EXPLAINER_RENDER_QUEUE_MAX_ENV } from "./services/explainer-render-jobs.js";

const nonNegativeInt = (name: string) => (v: string) =>
  /^\d+$/.test(v.trim()) ? null : `${name} must be a non-negative integer (got ${JSON.stringify(v)})`;

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (existing guards stay authoritative):
 * INTERNAL_SERVICE_TOKEN (module-import fail-fast in lib/tenant.ts),
 * INTERNAL_AI_TOKEN + BRAIN_SVC_URL (services/content-generator.ts /
 * routes/sessions.ts requireUrl) and NATS_URL (getRealtimeBus() throws at
 * boot in production when the broker is unset/unreachable).
 */
export const bootEnvContract: BootEnvContract = {
  service: "learning-svc",
  vars: [
    // Sessions, assignments, usage ledger, and progress are relational.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Best-effort peer integrations (mastery signals, recommendations,
    // scratch-pad recognition, ledger, RAI checks) — validated when set.
    { name: "MASTERY_SVC_URL", kind: "url", required: false },
    { name: "RECOMMENDATION_SVC_URL", kind: "url", required: false },
    { name: "MATH_RECOGNIZER_URL", kind: "url", required: false },
    { name: "PROBLEM_SESSION_SVC_URL", kind: "url", required: false },
    { name: "RESPONSIBLE_AI_SVC_URL", kind: "url", required: false },
    { name: "SUBJECT_BRAIN_SVC_URL", kind: "url", required: false },
    // Child-Profile Adaptive Teaching pack (A01/R6): serving-policy switches
    // are validated when set — an invalid value refuses to boot in
    // production/staging instead of silently weakening a gate (the runtime
    // also fails closed: enforce / deny).
    {
      name: INSTRUCTION_CONTRACT_ENFORCEMENT_ENV,
      kind: "string",
      required: false,
      validate: validateInstructionContractEnforcementValue,
    },
    {
      name: DRAFT_CONCEPT_CONTENT_ENV,
      kind: "string",
      required: false,
      validate: (v) =>
        ["allow", "deny"].includes(v.trim().toLowerCase())
          ? null
          : `${DRAFT_CONCEPT_CONTENT_ENV} must be "allow" or "deny" (got ${JSON.stringify(v)})`,
    },
    // Profile Visibility & Recap pack: draft explanation extensions (same
    // allow|deny switch, prod default deny) and the render admission bounds.
    {
      name: DRAFT_EXPLANATION_CONTENT_ENV,
      kind: "string",
      required: false,
      validate: (v) =>
        ["allow", "deny"].includes(v.trim().toLowerCase())
          ? null
          : `${DRAFT_EXPLANATION_CONTENT_ENV} must be "allow" or "deny" (got ${JSON.stringify(v)})`,
    },
    { name: EXPLAINER_RENDER_DAILY_CAP_ENV, kind: "string", required: false, validate: nonNegativeInt(EXPLAINER_RENDER_DAILY_CAP_ENV) },
    { name: EXPLAINER_RENDER_QUEUE_MAX_ENV, kind: "string", required: false, validate: nonNegativeInt(EXPLAINER_RENDER_QUEUE_MAX_ENV) },
    // Encoded explainer media storage: S3 when a bucket is set, else local disk.
    { name: "EXPLAINER_MEDIA_S3_BUCKET", kind: "string", required: false },
    { name: "EXPLAINER_MEDIA_S3_ENDPOINT", kind: "url", required: false },
  ],
};
