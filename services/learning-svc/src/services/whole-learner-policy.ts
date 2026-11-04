/**
 * BH-09 + SEC-4 — district approval, per-topic parent consent and the
 * release flag for sensitive P8 payloads, at serve AND answer time
 * (learning-svc owned; the P8 client gate `isWholeLearnerLiteracyAvailable`
 * is defense in depth only).
 *
 * Three trusted inputs, all server-side:
 *
 *   1. The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL
 *      (@aivo/feature-flags, default OFF everywhere). OFF → no P8 HEALTH or
 *      SEL task (Harmony HAR-*, Vigor VIG-*) is serialized to any client for
 *      any tenant, whatever the district says.
 *   2. The district's approved policy for the SENSITIVE subset (VIG-LIT
 *      whose sensitivity is not `general`, and the feelings check-ins
 *      HAR-CHECK / VIG-FEEL), read from
 *      district_settings.feature_overrides.wholeLearnerSensitiveContent —
 *      a governed key only identity-svc's two-person policy routes write.
 *      Only the written shape (`@aivo/db` parseWholeLearnerSetting) approves
 *      anything: the retired `{ approved: true }` boolean reads as NOT
 *      approved. The topic must be enabled for the learner's grade band.
 *      Content-asserted `payload.districtApproved` is never read; on the
 *      wire it is STAMPED from this policy.
 *   3. The learner's per-topic PARENT CONSENT, owned by family-svc and read
 *      over the internal contract (./whole-learner-consent-client.ts). A
 *      consent counts only when granted, for the topic's CURRENT policy
 *      binding, inside its window, and while the learner's rights have not
 *      transferred. Missing, revoked, bound to another policy version, or
 *      family-svc unreachable → the step is withheld. District approval
 *      alone is never enough.
 *
 * A gated step is served as a neutral `teach` placeholder — its prompt,
 * payload and every other field withheld — so the client renders a plain
 * card and no P8 payload ever leaves the server. An answer to a gated step
 * (an acknowledgement of the placeholder, or a response to a task whose
 * approval or consent was revoked mid-task) is recorded neutrally by the
 * answer route: never scored, work kept, nothing re-served.
 *
 * Health and SEL content stays OFF; this enables nothing.
 */
import { and, eq } from "drizzle-orm";
import {
  districtSettings,
  learners,
  parseWholeLearnerSetting,
  topicOfferedFor,
  wholeLearnerGradeBandFor,
  wholeLearnerRightsTransferred,
  type WholeLearnerPolicyGradeBand,
  type WholeLearnerSensitiveTopic,
  type WholeLearnerSetting,
} from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { WHOLE_LEARNER_LITERACY_TOPICS, type Lesson, type Step, type WholeLearnerPlaceholderCode } from "@aivo/lesson-shell";
import { wholeLearnerSchemaOf } from "./whole-learner-safety.js";
import { fetchWholeLearnerConsents, type WholeLearnerConsentFetch } from "./whole-learner-consent-client.js";

export const WHOLE_LEARNER_POLICY_VERSION = "whole-learner-policy@v2" as const;

/** The reasons a step is withheld / an answer to it is recorded neutrally. */
export type WholeLearnerWithholdReason = "feature_disabled" | "district_approval_required" | "parent_consent_required";

export interface WholeLearnerWithhold {
  reason: WholeLearnerWithholdReason;
}

export interface WholeLearnerDistrictPolicy {
  /** True only when the district's approved policy enables at least one topic. */
  sensitiveApproved: boolean;
  source: "platform_default" | "district_settings";
  version: string;
  /** The parsed approved policy (null = nothing approved). */
  setting: WholeLearnerSetting | null;
}

export interface WholeLearnerServePolicy extends WholeLearnerDistrictPolicy {
  /** The release flag — OFF by default in every environment. */
  releaseEnabled: boolean;
  /** The learner's grade band (null = unknown ⇒ no band-restricted topic). */
  gradeBand: WholeLearnerPolicyGradeBand | null;
  /** Topics with a parent consent valid for the CURRENT binding. */
  consentedTopics: ReadonlySet<WholeLearnerSensitiveTopic>;
  /** Where the consent answer came from — `unavailable` serves nothing sensitive. */
  consentSource: "family_svc" | "unavailable" | "not_needed";
}

export const PLATFORM_WHOLE_LEARNER_DISTRICT_POLICY: WholeLearnerDistrictPolicy = {
  sensitiveApproved: false,
  source: "platform_default",
  version: "platform@v1",
  setting: null,
};

/** The release flag, resolved through the one base resolver (kill switch honoured). */
export function wholeLearnerHealthSelEnabled(): boolean {
  return resolveEnterpriseFlags().wholeLearnerHealthSel;
}

/**
 * The district's approved policy from its settings row's
 * `featureOverrides.wholeLearnerSensitiveContent`. Only the shape
 * identity-svc writes on a second admin's approval approves anything;
 * anything else (absent, malformed, the retired `{ approved: true }`
 * boolean, a string "true", approved:false) is the platform default —
 * never a thrown error, never a silent approval.
 */
export function resolveWholeLearnerDistrictPolicy(featureOverrides: unknown): WholeLearnerDistrictPolicy {
  const setting = parseWholeLearnerSetting(featureOverrides);
  if (!setting) return PLATFORM_WHOLE_LEARNER_DISTRICT_POLICY;
  return {
    sensitiveApproved: setting.approved === true,
    source: "district_settings",
    version: `district-policy@v${setting.version}`,
    setting: setting.approved === true ? setting : null,
  };
}

/** Harmony and Vigor: the P8 HEALTH and SEL families the release flag gates. */
export function isWholeLearnerHealthSelSchema(schema: string): boolean {
  return schema.startsWith("HAR-") || schema.startsWith("VIG-");
}

type GateStep = { domainTask?: { schema?: string; payload?: Record<string, unknown> } | null };

/**
 * The sensitive subset: health-literacy cards whose topic is not general
 * (a missing sensitivity is treated as sensitive — never the other way) and
 * the feelings check-ins.
 */
export function isSensitiveWholeLearnerStep(step: GateStep): boolean {
  const schema = step.domainTask?.schema;
  if (!schema) return false;
  if (schema === "HAR-CHECK@v1" || schema === "VIG-FEEL@v1") return true;
  if (schema === "VIG-LIT@v1") return step.domainTask?.payload?.sensitivity !== "general";
  return false;
}

/**
 * The consent topic a sensitive step belongs to: the check-ins are
 * `feelings_checkin`; a sensitive health-literacy card names its topic in
 * `payload.consentTopic`. A sensitive card that names none (or an unknown
 * one) has no topic a parent could have consented to, so it is never served.
 */
export function sensitiveStepTopic(step: GateStep): WholeLearnerSensitiveTopic | null {
  const schema = step.domainTask?.schema;
  if (schema === "HAR-CHECK@v1" || schema === "VIG-FEEL@v1") return "feelings_checkin";
  if (schema === "VIG-LIT@v1") {
    const topic = step.domainTask?.payload?.consentTopic;
    return typeof topic === "string" && (WHOLE_LEARNER_LITERACY_TOPICS as readonly string[]).includes(topic)
      ? (topic as WholeLearnerSensitiveTopic)
      : null;
  }
  return null;
}

/** The topics for which a family-svc answer is a valid, current grant. */
export function consentedTopicsFrom(
  fetched: WholeLearnerConsentFetch,
  setting: WholeLearnerSetting | null,
  now: Date = new Date(),
): Set<WholeLearnerSensitiveTopic> {
  const out = new Set<WholeLearnerSensitiveTopic>();
  if (!fetched.ok || !setting || fetched.facts.rightsTransferred) return out;
  for (const c of fetched.facts.consents) {
    const binding = setting.topics[c.topic]?.binding;
    if (!binding || c.granted !== true || c.policyVersion !== binding) continue;
    if (c.effectiveUntil && new Date(c.effectiveUntil).getTime() <= now.getTime()) continue;
    out.add(c.topic);
  }
  return out;
}

async function learnerFacts(db: any, tenantId: string, learnerId: string) {
  const [row] = await db
    .select({ gradeLevel: learners.gradeLevel, dateOfBirth: learners.dateOfBirth })
    .from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
    .limit(1);
  if (!row) return null;
  return { gradeBand: wholeLearnerGradeBandFor(row.gradeLevel), rightsTransferred: wholeLearnerRightsTransferred(row.dateOfBirth) };
}

/**
 * The serve policy for one learner: the flag, the district's approved
 * policy and the learner's current parent consent. Pass the steps about to
 * be served/answered so family-svc is asked only when one of them could be
 * served under the district's policy at all.
 */
export async function wholeLearnerServePolicy(
  db: any,
  tenantId: string,
  learnerId: string | null | undefined,
  steps?: readonly GateStep[],
): Promise<WholeLearnerServePolicy> {
  const [row] = await db
    .select({ featureOverrides: districtSettings.featureOverrides })
    .from(districtSettings)
    .where(and(eq(districtSettings.tenantId, tenantId)))
    .limit(1);
  const district = resolveWholeLearnerDistrictPolicy(row?.featureOverrides ?? null);
  const releaseEnabled = wholeLearnerHealthSelEnabled();
  const base: WholeLearnerServePolicy = {
    releaseEnabled,
    ...district,
    gradeBand: null,
    consentedTopics: new Set(),
    consentSource: "not_needed",
  };
  if (!releaseEnabled || !district.sensitiveApproved || !learnerId) return base;
  const facts = await learnerFacts(db, tenantId, learnerId);
  if (!facts) return base;
  const policy: WholeLearnerServePolicy = { ...base, gradeBand: facts.gradeBand };
  const candidates = (steps ?? []).filter(isSensitiveWholeLearnerStep).map(sensitiveStepTopic);
  const needed = steps === undefined || candidates.some((topic) => topic && topicOfferedFor(district.setting, topic, facts.gradeBand));
  if (!needed || facts.rightsTransferred) return policy;
  const fetched = await fetchWholeLearnerConsents(tenantId, learnerId);
  return {
    ...policy,
    consentedTopics: consentedTopicsFrom(fetched, district.setting),
    consentSource: fetched.ok ? "family_svc" : "unavailable",
  };
}

/** Why this step may not be served under `policy`, or null when it may. */
export function wholeLearnerStepGate(step: GateStep, policy: WholeLearnerServePolicy): WholeLearnerWithhold | null {
  const schema = wholeLearnerSchemaOf(step.domainTask?.schema);
  if (!schema) return null;
  if (isWholeLearnerHealthSelSchema(schema) && !policy.releaseEnabled) return { reason: "feature_disabled" };
  if (!isSensitiveWholeLearnerStep(step)) return null;
  if (!policy.sensitiveApproved) return { reason: "district_approval_required" };
  const topic = sensitiveStepTopic(step);
  const offered = topic ? topicOfferedFor(policy.setting, topic, policy.gradeBand) : null;
  if (!topic || !offered) return { reason: "district_approval_required" };
  if (topic === "feelings_checkin" && policy.setting?.crisisProtocolOnFile !== true) return { reason: "district_approval_required" };
  if (!policy.consentedTopics.has(topic)) return { reason: "parent_consent_required" };
  return null;
}

/**
 * The typed code every withheld HAR-* / VIG-* placeholder carries; the apps
 * translate it. One neutral code whatever the reason (see the contract).
 */
export const WHOLE_LEARNER_WITHHELD_PLACEHOLDER_CODE: WholeLearnerPlaceholderCode = "whole_learner.unavailable";

/**
 * @deprecated English fallback for clients older than `placeholderCode`;
 * kept for one release, then removed. New clients render the code.
 */
export const WHOLE_LEARNER_WITHHELD_TITLE = "Not available right now";
/**
 * @deprecated English fallback for clients older than `placeholderCode`;
 * kept for one release, then removed. New clients render the code.
 */
export const WHOLE_LEARNER_WITHHELD_PROMPT = "This activity isn't available right now. Tap next to keep going.";

/**
 * The step a client receives for a gated task: a neutral teach card that
 * keeps only the step's identity and position, plus the typed
 * `placeholderCode`. Every other field — the prompt, the domain task and
 * its payload, hints, choices, scenes, copy — is withheld. For a served
 * VIG-LIT the wire `districtApproved` is stamped from the trusted policy,
 * never copied from content.
 */
export function withholdWholeLearnerStep(step: Step, policy: WholeLearnerServePolicy): Step {
  if (wholeLearnerStepGate(step, policy)) {
    return {
      id: step.id,
      stage: step.stage,
      kind: "teach",
      placeholderCode: WHOLE_LEARNER_WITHHELD_PLACEHOLDER_CODE,
      // Deprecated English copy for old clients (one release).
      prompt: WHOLE_LEARNER_WITHHELD_PROMPT,
      title: WHOLE_LEARNER_WITHHELD_TITLE,
      hints: [],
    };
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

/** A stored lesson gated for one learner (the policy is resolved for exactly these steps). */
export async function withheldForLearner(db: any, tenantId: string, learnerId: string | null | undefined, lesson: Lesson): Promise<Lesson> {
  return withholdWholeLearnerSteps(lesson, await wholeLearnerServePolicy(db, tenantId, learnerId, lesson.steps));
}

/** A step list (resume tail, replacement steps) gated for one learner. */
export async function withheldStepsForLearner(
  db: any,
  tenantId: string,
  learnerId: string | null | undefined,
  steps: readonly Step[],
): Promise<Step[]> {
  return withholdWholeLearnerStepList(steps, await wholeLearnerServePolicy(db, tenantId, learnerId, steps));
}
