/**
 * BH-09 — district approval and the release flag for sensitive P8 payloads,
 * at serve AND answer time (learning-svc owned; the P8 client gate
 * `isWholeLearnerLiteracyAvailable` is defense in depth only).
 *
 * Two trusted inputs, both server-side:
 *
 *   1. The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL
 *      (@aivo/feature-flags, default OFF everywhere). OFF → no P8 HEALTH or
 *      SEL task (Harmony HAR-*, Vigor VIG-*) is serialized to any client for
 *      any tenant, whatever the district says.
 *   2. The district's approval for the SENSITIVE subset (VIG-LIT whose
 *      sensitivity is not `general`, and the feelings check-ins HAR-CHECK /
 *      VIG-FEEL), read from the existing per-tenant settings store
 *      (district_settings.feature_overrides.wholeLearnerSensitiveContent),
 *      exactly like the foundation-planning policy. Content-asserted
 *      `payload.districtApproved` is never read; on the wire it is STAMPED
 *      from this policy.
 *
 * A gated step is served as a neutral `teach` placeholder — its prompt,
 * payload and every other field withheld — so the client renders a plain
 * card and no P8 payload ever leaves the server. An answer to a gated step
 * (an acknowledgement of the placeholder, or a response to a task whose
 * approval was revoked mid-task) is recorded neutrally by the answer route:
 * never scored, work kept, nothing re-served.
 *
 * Health and SEL content stays OFF; this enables nothing.
 */
import { and, eq } from "drizzle-orm";
import { districtSettings } from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import type { Lesson, Step } from "@aivo/lesson-shell";
import { wholeLearnerSchemaOf } from "./whole-learner-safety.js";

export const WHOLE_LEARNER_POLICY_VERSION = "whole-learner-policy@v1" as const;

/** The reasons a step is withheld / an answer to it is recorded neutrally. */
export type WholeLearnerWithholdReason = "feature_disabled" | "district_approval_required";

export interface WholeLearnerWithhold {
  reason: WholeLearnerWithholdReason;
}

export interface WholeLearnerDistrictPolicy {
  /** True only when the district's settings row says so (a strict boolean). */
  sensitiveApproved: boolean;
  source: "platform_default" | "district_settings";
  version: string;
}

export interface WholeLearnerServePolicy extends WholeLearnerDistrictPolicy {
  /** The release flag — OFF by default in every environment. */
  releaseEnabled: boolean;
}

export const PLATFORM_WHOLE_LEARNER_DISTRICT_POLICY: WholeLearnerDistrictPolicy = {
  sensitiveApproved: false,
  source: "platform_default",
  version: "platform@v1",
};

/** The release flag, resolved through the one base resolver (kill switch honoured). */
export function wholeLearnerHealthSelEnabled(): boolean {
  return resolveEnterpriseFlags().wholeLearnerHealthSel;
}

/**
 * The district's approval of sensitive P8 content from its settings row's
 * `featureOverrides.wholeLearnerSensitiveContent` object. Only
 * `{ approved: true }` approves; anything else (absent, malformed, a
 * string "true", approved:false) is the platform default — never a thrown
 * error, never a silent approval.
 */
export function resolveWholeLearnerDistrictPolicy(featureOverrides: unknown): WholeLearnerDistrictPolicy {
  const raw =
    featureOverrides && typeof featureOverrides === "object" && !Array.isArray(featureOverrides)
      ? (featureOverrides as Record<string, unknown>).wholeLearnerSensitiveContent
      : undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return PLATFORM_WHOLE_LEARNER_DISTRICT_POLICY;
  const o = raw as Record<string, unknown>;
  const version = typeof o.version === "number" && Number.isInteger(o.version) && o.version >= 1 ? o.version : 1;
  return {
    sensitiveApproved: o.approved === true,
    source: "district_settings",
    version: `district-settings@v${version}`,
  };
}

/** The serve policy for one tenant: the flag plus the district's approval. */
export async function wholeLearnerServePolicy(db: any, tenantId: string): Promise<WholeLearnerServePolicy> {
  const [row] = await db
    .select({ featureOverrides: districtSettings.featureOverrides })
    .from(districtSettings)
    .where(and(eq(districtSettings.tenantId, tenantId)))
    .limit(1);
  return { releaseEnabled: wholeLearnerHealthSelEnabled(), ...resolveWholeLearnerDistrictPolicy(row?.featureOverrides ?? null) };
}

/** Harmony and Vigor: the P8 HEALTH and SEL families the release flag gates. */
export function isWholeLearnerHealthSelSchema(schema: string): boolean {
  return schema.startsWith("HAR-") || schema.startsWith("VIG-");
}

/**
 * The sensitive subset: health-literacy cards whose topic is not general
 * (a missing sensitivity is treated as sensitive — never the other way) and
 * the feelings check-ins.
 */
export function isSensitiveWholeLearnerStep(step: { domainTask?: { schema?: string; payload?: Record<string, unknown> } | null }): boolean {
  const schema = step.domainTask?.schema;
  if (!schema) return false;
  if (schema === "HAR-CHECK@v1" || schema === "VIG-FEEL@v1") return true;
  if (schema === "VIG-LIT@v1") return step.domainTask?.payload?.sensitivity !== "general";
  return false;
}

/** Why this step may not be served under `policy`, or null when it may. */
export function wholeLearnerStepGate(
  step: { domainTask?: { schema?: string; payload?: Record<string, unknown> } | null },
  policy: WholeLearnerServePolicy,
): WholeLearnerWithhold | null {
  const schema = wholeLearnerSchemaOf(step.domainTask?.schema);
  if (!schema) return null;
  if (isWholeLearnerHealthSelSchema(schema) && !policy.releaseEnabled) return { reason: "feature_disabled" };
  if (isSensitiveWholeLearnerStep(step) && !policy.sensitiveApproved) return { reason: "district_approval_required" };
  return null;
}

export const WHOLE_LEARNER_WITHHELD_TITLE = "Not available right now";
export const WHOLE_LEARNER_WITHHELD_PROMPT = "This activity isn't available right now. Tap next to keep going.";

/**
 * The step a client receives for a gated task: a neutral teach card that
 * keeps only the step's identity and position. Every other field — the
 * prompt, the domain task and its payload, hints, choices, scenes, copy —
 * is withheld. For a served VIG-LIT the wire `districtApproved` is stamped
 * from the trusted policy, never copied from content.
 */
export function withholdWholeLearnerStep(step: Step, policy: WholeLearnerServePolicy): Step {
  if (wholeLearnerStepGate(step, policy)) {
    return { id: step.id, stage: step.stage, kind: "teach", prompt: WHOLE_LEARNER_WITHHELD_PROMPT, hints: [], title: WHOLE_LEARNER_WITHHELD_TITLE };
  }
  if (step.domainTask?.schema === "VIG-LIT@v1") {
    return { ...step, domainTask: { ...step.domainTask, payload: { ...step.domainTask.payload, districtApproved: policy.sensitiveApproved } } as Step["domainTask"] };
  }
  return step;
}

export function withholdWholeLearnerStepList(steps: readonly Step[], policy: WholeLearnerServePolicy): Step[] {
  return steps.map((step) => withholdWholeLearnerStep(step, policy));
}

/** Apply the gate to a stored lesson before projection, at EVERY wire exit. */
export function withholdWholeLearnerSteps(lesson: Lesson, policy: WholeLearnerServePolicy): Lesson {
  return { ...lesson, steps: withholdWholeLearnerStepList(lesson.steps, policy) };
}
