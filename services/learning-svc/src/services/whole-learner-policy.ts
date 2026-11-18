/**
 * BH-09 — the serving rule for sensitive P8 (health & SEL) payloads, at
 * serve AND answer time (learning-svc owned; the P8 client gate
 * `isWholeLearnerLiteracyAvailable` is defense in depth only).
 *
 * `docs/redesign/whole-learner-district-policy.md` §4: a SENSITIVE step is
 * served only when ALL of these hold for the `(tenant, learner)` of the
 * request — resolved fresh per request, never cached across requests:
 *
 *   1. the release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL is ON
 *      (@aivo/feature-flags, default OFF everywhere; the outermost gate —
 *      OFF, no P8 HEALTH or SEL task (Harmony HAR-*, Vigor VIG-*) is
 *      serialized to any client for any tenant, and nothing below is read);
 *   2. the district's jurisdiction is on record (district_settings);
 *   3. every pack layer that jurisdiction requires is ACTIVE
 *      (whole_learner_policy_packs; a missing or unreviewed state pack
 *      blocks even when the national pack is active);
 *   4. the district's ACTIVE policy version enables the topic for the
 *      learner's grade band — and the legal floor those packs resolve to
 *      still allows the topic for that band (a pack tightened after the
 *      version was approved takes effect at the next request);
 *   5. the learner's consent is satisfied for the topic, bound to THAT
 *      version (`@aivo/db` consentSatisfied: opt-in needs a granted,
 *      unrevoked, effective row; opt-out needs the parent notice dispatched
 *      at least noticeLeadDays ago — never true until the notice pipeline
 *      exists; past rightsTransferAge only the student's own row counts;
 *      an unknown date of birth with a transfer age on the floor serves
 *      nothing);
 *   6. no open IEP/504 exclusion names the topic for the learner;
 *   7. for feelings check-ins and any topic whose floor requires one, the
 *      active version carries a complete crisis protocol.
 *
 * Topic mapping (`@aivo/db` wholeLearnerTopicForStep): HAR-CHECK / VIG-FEEL
 * → feelings_checkin; VIG-LIT `general` → nutrition_general (release flag
 * only, as before); any other VIG-LIT → its `payload.policyTopic`, and a
 * sensitive card naming none is withheld (`topic_unknown`). The remaining
 * HAR-/VIG- schemas are not sensitive: the release flag alone. Nothing
 * content-asserted is trusted — `payload.districtApproved` is never read;
 * on the wire it is STAMPED from this decision.
 *
 * Anything else serves a neutral `teach` placeholder — the prompt, payload
 * and every other field withheld — so the client renders a plain card and
 * no P8 payload ever leaves the server. An answer to a gated step (an
 * acknowledgement of the placeholder, or a response to a task whose version
 * or consent was revoked mid-task) is recorded neutrally by the answer
 * route: never scored, work kept, nothing re-served.
 *
 * Health and SEL content stays OFF; this enables nothing.
 */
import {
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  WHOLE_LEARNER_TOPIC_UNKNOWN,
  ageInYears,
  consentRowsForTopic,
  evaluateConsentDecision,
  gradeBandForGradeLevel,
  isWholeLearnerConsentMode,
  isWholeLearnerSensitiveTopic,
  loadActiveDistrictPolicy,
  loadActivePacks,
  loadDistrictJurisdiction,
  loadLearnerExclusions,
  loadLearnerPolicyFacts,
  loadWholeLearnerConsentRows,
  resolveWholeLearnerFloors,
  strictestConsentMode,
  wholeLearnerTopicForStep,
  type DistrictWholeLearnerPolicyRow,
  type ResolvedWholeLearnerFloors,
  type WholeLearnerConsentMode,
  type WholeLearnerConsentRow,
  type WholeLearnerCrisisProtocol,
  type WholeLearnerGradeBand,
  type WholeLearnerJurisdiction,
  type WholeLearnerLearnerFacts,
  type WholeLearnerPackResolution,
  type WholeLearnerPolicyDb,
  type WholeLearnerTopic,
  type WholeLearnerTopicUnknown,
} from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import type { Lesson, Step } from "@aivo/lesson-shell";
import { stableDigest } from "../lib/learning-experience.js";
import { isTenantFlagEnabled } from "../lib/tenant-flags.js";
import { loadDomainItem } from "./domain-item-bank.js";
import {
  isWholeLearnerAnySchema,
  verifyWholeLearnerItemApproval,
  type WholeLearnerScopeCheckContext,
} from "./whole-learner-approval.js";
import { wholeLearnerSchemaOf } from "./whole-learner-safety.js";

export const WHOLE_LEARNER_POLICY_VERSION = "whole-learner-policy@v2" as const;

/** `WholeLearnerServePolicy.version` when the district has no active policy version. */
export const WHOLE_LEARNER_NO_DISTRICT_VERSION = "none" as const;

/** The reasons a step is withheld / an answer to it is recorded neutrally (design §4 + approval digest/scope, in order). */
export const WHOLE_LEARNER_WITHHOLD_REASONS = [
  "feature_disabled",
  "topic_unknown",
  "jurisdiction_unknown",
  "pack_not_active",
  "topic_not_enabled",
  "grade_band_unknown",
  "grade_band_excluded",
  "consent_required",
  "rights_transferred_consent_required",
  "iep_excluded",
  "crisis_protocol_required",
  "approval_digest_mismatch",
  "scope_not_approved",
] as const;
export type WholeLearnerWithholdReason = (typeof WHOLE_LEARNER_WITHHOLD_REASONS)[number];

export interface WholeLearnerWithhold {
  reason: WholeLearnerWithholdReason;
}

/** What `wholeLearnerTopicForStep` yields for a step: a topic, the fail-closed unknown, or null (not topic-gated). */
export type WholeLearnerPolicyTopic = WholeLearnerTopic | WholeLearnerTopicUnknown | null;

export interface WholeLearnerServePolicy {
  /** The release flag — OFF by default in every environment. */
  releaseEnabled: boolean;
  /** `district_whole_learner_policies.id` of the active version, or "none" (the audit's policyVersion). */
  version: string;
  source: "district_policy" | "platform_default";
  /** The learner's policy grade band from `learners.grade_level`; null when unknown (withheld). */
  gradeBand: WholeLearnerGradeBand | null;
  /** Resolved statutory floors when active policy packs are loaded (null otherwise). */
  floors?: ResolvedWholeLearnerFloors | null;
  /** Why `topic` may not be served to this learner in band `band`, or null when it may. */
  decide(topic: WholeLearnerPolicyTopic, band: WholeLearnerGradeBand | null): WholeLearnerWithhold | null;
}

/** The release flag, resolved through the one base resolver (kill switch honoured). */
export function wholeLearnerHealthSelEnabled(): boolean {
  return resolveEnterpriseFlags().wholeLearnerHealthSel;
}

export async function wholeLearnerHealthSelEnabledForTenant(
  db: WholeLearnerPolicyDb,
  tenantId: string | null | undefined,
): Promise<boolean> {
  return isTenantFlagEnabled(db, tenantId, "wholeLearnerHealthSel");
}

/** A complete crisis protocol: the three fields the district screen collects, each non-blank (same rule as proposal validation). */
export function wholeLearnerCrisisProtocolComplete(value: unknown): value is WholeLearnerCrisisProtocol {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  return (["responderRole", "hours", "afterHoursFallback"] as const).every((k) => typeof p[k] === "string" && (p[k] as string).trim().length > 0);
}

/** Every fact design §4 reads, loaded once per `(tenantId, learnerId)` request. */
interface WholeLearnerPolicyFacts {
  jurisdiction: WholeLearnerJurisdiction | null;
  packs: WholeLearnerPackResolution | null;
  floors: ResolvedWholeLearnerFloors | null;
  version: DistrictWholeLearnerPolicyRow | null;
  learner: WholeLearnerLearnerFacts | null;
  consentRows: readonly WholeLearnerConsentRow[];
  /** Topics with an OPEN IEP/504 exclusion for the learner. */
  excludedTopics: ReadonlySet<string>;
  now: Date;
}

/** The policy with the release flag OFF: nothing is read, every HEALTH/SEL step is withheld. */
function releaseDisabledPolicy(): WholeLearnerServePolicy {
  return {
    releaseEnabled: false,
    version: WHOLE_LEARNER_NO_DISTRICT_VERSION,
    source: "platform_default",
    gradeBand: null,
    floors: null,
    decide: (topic) => (topic === null ? null : { reason: "feature_disabled" }),
  };
}

function packLayersMatchLegalDigest(packs: WholeLearnerPackResolution | null): boolean {
  if (!packs || packs.status !== "active") return false;
  for (const layer of packs.layers) {
    const activeRow = packs.packs.find((p) => p.id === layer.packId);
    const legalReview = (activeRow?.legalReview ?? null) as unknown as Record<string, unknown> | null;
    if (
      legalReview &&
      typeof legalReview.rulesDigest === "string" &&
      stableDigest(activeRow?.rules ?? []) !== legalReview.rulesDigest
    ) {
      return false;
    }
  }
  return true;
}

/**
 * The one decision, pure over the loaded facts (design §4 conditions 2–7 in
 * order; condition 1 is handled before anything is read). Fail closed: a
 * missing or malformed fact withholds, it never defaults.
 */
function decideFromFacts(facts: WholeLearnerPolicyFacts, topic: WholeLearnerPolicyTopic, band: WholeLearnerGradeBand | null): WholeLearnerWithhold | null {
  if (topic === null) return null;
  if (topic === WHOLE_LEARNER_TOPIC_UNKNOWN) return { reason: "topic_unknown" };
  // nutrition_general (VIG-LIT `general`): the release flag only, as today.
  if (!isWholeLearnerSensitiveTopic(topic)) return null;

  // 2. jurisdiction on record.
  if (!facts.jurisdiction) return { reason: "jurisdiction_unknown" };
  // 3. every required pack layer active (and matching any counsel-bound rulesDigest).
  if (!facts.packs || facts.packs.status !== "active" || !facts.floors) return { reason: "pack_not_active" };
  const floor = facts.floors.full.get(topic);
  if (!floor) return { reason: "pack_not_active" };

  // 4. an active district version enables the topic for the band — within the floor.
  const version = facts.version;
  const choice = version && Array.isArray(version.topics) ? version.topics.find((t) => t && t.topic === topic) : undefined;
  if (!version || !choice || choice.enabled !== true || !floor.allowed) return { reason: "topic_not_enabled" };
  const choiceMode: WholeLearnerConsentMode = isWholeLearnerConsentMode(choice.consentMode) ? choice.consentMode : "not_permitted";
  const mode = strictestConsentMode(choiceMode, floor.consentMode);
  if (mode === "not_permitted") return { reason: "topic_not_enabled" };
  if (!band) return { reason: "grade_band_unknown" };
  const choiceBands = Array.isArray(choice.gradeBands) ? choice.gradeBands : [];
  if (!choiceBands.includes(band) || !floor.gradeBands.includes(band)) return { reason: "grade_band_excluded" };

  // 5. consent, bound to THIS version (rights transfer and unknown age inside).
  const choiceLead = typeof choice.noticeLeadDays === "number" && Number.isFinite(choice.noticeLeadDays) ? choice.noticeLeadDays : 0;
  const consent = evaluateConsentDecision({
    offered: true,
    mode,
    rows: consentRowsForTopic(facts.consentRows, topic),
    activeVersionId: version.id,
    activatedAt: version.effectiveFrom ?? null,
    noticeDispatchedAt: version.noticeDispatchedAt ?? null,
    noticeLeadDays: Math.max(choiceLead, floor.noticeLeadDays),
    learnerAgeYears: ageInYears(facts.learner?.dateOfBirth ?? null, facts.now),
    rightsTransferAge: floor.rightsTransferAge,
    now: facts.now,
  });
  if (!consent.satisfied) return { reason: consent.rightsTransferred ? "rights_transferred_consent_required" : "consent_required" };

  // 6. no open IEP/504 exclusion.
  if (facts.excludedTopics.has(topic)) return { reason: "iep_excluded" };

  // 7. a crisis protocol on file for check-ins and any topic whose floor requires one.
  if ((topic === "feelings_checkin" || floor.crisisProtocolRequired) && !wholeLearnerCrisisProtocolComplete(version.crisisProtocol)) {
    return { reason: "crisis_protocol_required" };
  }
  return null;
}

/**
 * The serve policy for one learner in one tenant, resolved fresh from the
 * database for this request (no cross-request cache; `db` may be the pool
 * or the request's transaction). With the release flag OFF nothing is read.
 */
export async function wholeLearnerServePolicy(
  db: WholeLearnerPolicyDb,
  args: { tenantId: string; learnerId: string },
): Promise<WholeLearnerServePolicy> {
  if (!(await wholeLearnerHealthSelEnabledForTenant(db, args.tenantId))) return releaseDisabledPolicy();
  const now = new Date();
  const jurisdiction = await loadDistrictJurisdiction(db, args.tenantId);
  const packs = jurisdiction ? await loadActivePacks(db, jurisdiction.country, jurisdiction.subdivision) : null;
  const packsValid = packLayersMatchLegalDigest(packs);
  const floors = packs?.status === "active" && packsValid ? resolveWholeLearnerFloors(packs.layers) : null;
  const version = await loadActiveDistrictPolicy(db, args.tenantId);
  const learner = await loadLearnerPolicyFacts(db, { tenantId: args.tenantId, learnerId: args.learnerId });
  const consentRows =
    version && learner && floors
      ? await loadWholeLearnerConsentRows(db, { tenantId: args.tenantId, subjectIds: [learner.learnerId, learner.userId], topics: WHOLE_LEARNER_SENSITIVE_TOPICS })
      : [];
  const exclusions = learner ? await loadLearnerExclusions(db, { tenantId: args.tenantId, learnerId: args.learnerId }) : [];
  const facts: WholeLearnerPolicyFacts = {
    jurisdiction,
    packs,
    floors,
    version,
    learner,
    consentRows,
    excludedTopics: new Set(exclusions.map((e) => e.topic)),
    now,
  };
  return {
    releaseEnabled: true,
    version: version?.id ?? WHOLE_LEARNER_NO_DISTRICT_VERSION,
    source: version ? "district_policy" : "platform_default",
    gradeBand: gradeBandForGradeLevel(learner?.gradeLevel ?? null),
    floors,
    decide: (topic, band) => decideFromFacts(facts, topic, band),
  };
}

/**
 * One resolution per request handler: the first call reads, later calls
 * share the same promise. Never hold the result across requests.
 */
export function wholeLearnerServePolicyMemo(
  db: WholeLearnerPolicyDb,
  args: { tenantId: string; learnerId: string },
): () => Promise<WholeLearnerServePolicy> {
  let pending: Promise<WholeLearnerServePolicy> | null = null;
  return () => (pending ??= wholeLearnerServePolicy(db, args));
}

/** Harmony and Vigor: the P8 HEALTH and SEL families the release flag gates. */
export function isWholeLearnerHealthSelSchema(schema: string): boolean {
  return schema.startsWith("HAR-") || schema.startsWith("VIG-");
}

/** The policy topic of a lesson step (null: not topic-gated — the release flag alone). */
export function wholeLearnerStepTopic(step: { domainTask?: { schema?: string; payload?: Record<string, unknown> } | null }): WholeLearnerPolicyTopic {
  return wholeLearnerTopicForStep(step.domainTask?.schema, step.domainTask?.payload);
}

/**
 * The sensitive subset: health-literacy cards whose topic is not general
 * (a missing sensitivity is treated as sensitive — never the other way) and
 * the feelings check-ins. Everything district policy and consent gate.
 */
export function isSensitiveWholeLearnerStep(step: { domainTask?: { schema?: string; payload?: Record<string, unknown> } | null }): boolean {
  const topic = wholeLearnerStepTopic(step);
  return topic === WHOLE_LEARNER_TOPIC_UNKNOWN || isWholeLearnerSensitiveTopic(topic);
}

/** Why this step may not be served under `policy`, or null when it may. */
export function wholeLearnerStepGate(
  step: { domainTask?: { schema?: string; payload?: Record<string, unknown> } | null },
  policy: WholeLearnerServePolicy,
): WholeLearnerWithhold | null {
  const rawSchema = step.domainTask?.schema;
  const schema =
    wholeLearnerSchemaOf(rawSchema) ??
    (typeof rawSchema === "string" && isWholeLearnerHealthSelSchema(rawSchema) ? rawSchema : null);
  if (!schema) return null;
  if (isWholeLearnerHealthSelSchema(schema) && !policy.releaseEnabled) return { reason: "feature_disabled" };
  return policy.decide(wholeLearnerStepTopic(step), policy.gradeBand);
}

/**
 * Full serve/answer gate including banked `domain_items` approval + content/
 * rubric/pack digest + review scope verification whenever `step.domainTask`
 * references a banked Whole-Learner item.
 */
export async function wholeLearnerBankedStepGate(
  db: any,
  step: {
    domainTask?: {
      schema?: string;
      payload?: Record<string, unknown>;
      itemRef?: { itemKey: string; version: number } | null;
    } | null;
  },
  policy: WholeLearnerServePolicy,
  context?: Omit<WholeLearnerScopeCheckContext, "gradeBand" | "topic">,
): Promise<WholeLearnerWithhold | null> {
  const policyGate = wholeLearnerStepGate(step, policy);
  if (policyGate) return policyGate;
  const rawSchema = step.domainTask?.schema;
  const ref = step.domainTask?.itemRef;
  if (!db || !ref || !isWholeLearnerAnySchema(rawSchema)) return null;
  const item = await loadDomainItem(db, ref.itemKey, ref.version);
  if (!item || item.status !== "approved") {
    return isWholeLearnerHealthSelSchema(rawSchema) ? { reason: "approval_digest_mismatch" } : null;
  }
  // Also evaluate policy topic from the authoritative banked payload so an
  // item hydrated/stored under a sensitive topic cannot bypass topic checks.
  const effectiveTopic =
    wholeLearnerTopicForStep(item.schema, (item.payload ?? undefined) as Record<string, unknown> | undefined) ??
    wholeLearnerStepTopic(step);
  const itemPolicyDecision = policy.decide(effectiveTopic, policy.gradeBand);
  if (itemPolicyDecision) return itemPolicyDecision;
  const verified = verifyWholeLearnerItemApproval(item, {
    gradeBand: policy.gradeBand,
    topic: typeof effectiveTopic === "string" ? effectiveTopic : null,
    ...context,
  });
  if (!verified.ok) return { reason: verified.reason };
  return null;
}

export const WHOLE_LEARNER_WITHHELD_TITLE = "Not available right now";
export const WHOLE_LEARNER_WITHHELD_PROMPT = "This activity isn't available right now. Tap next to keep going.";

function withheldPlaceholderStep(step: Step): Step {
  return {
    id: step.id,
    stage: step.stage,
    kind: "teach",
    prompt: WHOLE_LEARNER_WITHHELD_PROMPT,
    hints: [],
    title: WHOLE_LEARNER_WITHHELD_TITLE,
  };
}

function stampServedWholeLearnerStep(step: Step, policy: WholeLearnerServePolicy): Step {
  if (step.domainTask?.schema === "VIG-LIT@v1") {
    const districtApproved = policy.decide(wholeLearnerStepTopic(step), policy.gradeBand) === null;
    return {
      ...step,
      domainTask: {
        ...step.domainTask,
        payload: { ...step.domainTask.payload, districtApproved },
      } as Step["domainTask"],
    };
  }
  return step;
}

/**
 * The step a client receives for a gated task: a neutral teach card that
 * keeps only the step's identity and position. Every other field — the
 * prompt, the domain task and its payload, hints, choices, scenes, copy —
 * is withheld. For a served VIG-LIT the wire `districtApproved` is stamped
 * from the trusted decision (`decide(...) === null`), never copied from
 * content.
 */
export function withholdWholeLearnerStep(step: Step, policy: WholeLearnerServePolicy): Step {
  if (wholeLearnerStepGate(step, policy)) {
    return withheldPlaceholderStep(step);
  }
  return stampServedWholeLearnerStep(step, policy);
}

export function withholdWholeLearnerStepList(steps: readonly Step[], policy: WholeLearnerServePolicy): Step[] {
  return steps.map((step) => withholdWholeLearnerStep(step, policy));
}

/** Apply the gate to a stored lesson before projection, at EVERY wire exit. */
export function withholdWholeLearnerSteps(lesson: Lesson, policy: WholeLearnerServePolicy): Lesson {
  return { ...lesson, steps: withholdWholeLearnerStepList(lesson.steps, policy) };
}

export async function withholdWholeLearnerStepResolved(
  db: any,
  step: Step,
  policy: WholeLearnerServePolicy,
  context?: Omit<WholeLearnerScopeCheckContext, "gradeBand" | "topic">,
): Promise<Step> {
  if (await wholeLearnerBankedStepGate(db, step, policy, context)) {
    return withheldPlaceholderStep(step);
  }
  return stampServedWholeLearnerStep(step, policy);
}

export async function withholdWholeLearnerStepListResolved(
  db: any,
  steps: readonly Step[],
  policy: WholeLearnerServePolicy,
  context?: Omit<WholeLearnerScopeCheckContext, "gradeBand" | "topic">,
): Promise<Step[]> {
  const out: Step[] = [];
  for (const step of steps) {
    out.push(await withholdWholeLearnerStepResolved(db, step, policy, context));
  }
  return out;
}

export async function withholdWholeLearnerStepsResolved(
  db: any,
  lesson: Lesson,
  policy: WholeLearnerServePolicy,
  context?: Omit<WholeLearnerScopeCheckContext, "gradeBand" | "topic">,
): Promise<Lesson> {
  return {
    ...lesson,
    steps: await withholdWholeLearnerStepListResolved(db, lesson.steps, policy, context),
  };
}

