/**
 * AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS for learner-facing generation
 * (SEC-3, red team 2026-11-04).
 *
 * Guardrails are ON unless the flag is EXPLICITLY switched off
 * (0/false/no/off — the operator kill-switch). An unset or unparseable value
 * used to read as OFF, so a pod that lost the aivo-enterprise-flags ConfigMap
 * served children unevaluated replies; boot-env.ts still refuses such a pod
 * in production/staging, and this default covers every other path.
 */
const GUARDRAILS_OFF = new Set(["0", "false", "no", "off"]);

export function responsibleAiGuardrailsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const raw = (env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS ?? "").trim().toLowerCase();
  return !GUARDRAILS_OFF.has(raw);
}
