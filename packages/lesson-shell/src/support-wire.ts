/**
 * Support wire contract (Profile Visibility & Recap pack, Oct 2026 —
 * Prompt 1 §2/§3/§5). FROZEN names for the frontend handoff.
 *
 * What the learner client receives about supports is the LEARNER-SAFE
 * projection: which supports are in force and at what level, whether the
 * chosen task can deliver them on this device, and what to do when it
 * cannot. Authority (iep / therapist / parent …), raw accommodation tokens
 * and profile documents never reach the learner payload — adults read them
 * through the oversight API.
 *
 * Client delivery reports are CLAIMS about interaction. The server validates
 * them against the session's own support plan and records them; they can
 * never change profile status, certify correctness or upgrade mastery.
 */
import { z } from "zod";
import {
  CLIENT_CAPABILITIES,
  CLIENT_SUPPORT_DELIVERY_STATES,
  SUPPORT_KEYS,
  SUPPORT_UNAVAILABLE_CAUSES,
  type ClientCapability,
  type SupportDeliveryState,
  type SupportKey,
  type SupportLevel,
  type SupportReadinessReasonCode,
  type SupportReadinessStatus,
  type SupportRecoveryAction,
  type SupportRoute,
  type SupportTaskValidity,
  type SupportVerification,
} from "@aivo/pedagogy";

/**
 * Renderer contracts a client may declare beside its support capabilities.
 * They are not support capabilities (`CLIENT_CAPABILITIES`): no support's
 * route depends on one, and none is kept on the support ledger. They say
 * which additive step contracts this build can mount, so content that has a
 * version for older builds is selected by what the client can show.
 *   - `evidence_form`: the client mounts a step's `evidenceForm`
 *     (constructed-response/v1) and submits its response in `work`. Absent
 *     or false: a scored lesson version whose checks are evidence forms is
 *     never selected for this client; it is served the earlier version.
 *   - `generated_actions`: accessible item ordering, grouped placements
 *     and symbol responses to generated prompts, including switch scanning.
 *     This declaration does not verify delivery of any accommodation.
 */
export const CLIENT_RENDERER_CAPABILITIES = [
  "evidence_form",
  "generated_actions",
  "learner_experience_v2",
] as const;
export type ClientRendererCapability = (typeof CLIENT_RENDERER_CAPABILITIES)[number];

/** Capabilities a client may declare on prepare/reconcile (absent = undeclared). */
export const clientCapabilitiesSchema = z
  .object({
    ...(Object.fromEntries([...CLIENT_CAPABILITIES, ...CLIENT_RENDERER_CAPABILITIES].map((c) => [c, z.boolean().optional()])) as Record<
      ClientCapability | ClientRendererCapability,
      z.ZodOptional<z.ZodBoolean>
    >),
    supported_activity_contract: z.enum(["v1", "v2"]).optional(),
  })
  .strict();
export type ClientCapabilities = z.infer<typeof clientCapabilitiesSchema>;

/** Did the client declare that it renders an evidence form? Undeclared is no. */
export function clientRendersEvidenceForm(capabilities: unknown): boolean {
  return !!capabilities && typeof capabilities === "object" && (capabilities as Record<string, unknown>).evidence_form === true;
}

/** Did the client declare both Learner Experience V2 and activity contract v2? Undeclared is no (fail closed to V1). */
export function clientSupportsLearnerExperienceV2(capabilities: unknown): boolean {
  if (!capabilities || typeof capabilities !== "object") return false;
  const record = capabilities as Record<string, unknown>;
  return record.learner_experience_v2 === true && record.supported_activity_contract === "v2";
}

export type ExperienceVersion = "v1" | "v2";

export interface ExperienceResolutionInput {
  tenantEnabled: boolean;
  killSwitchActive: boolean;
  clientCapabilities: unknown;
  isHomework?: boolean;
}

export interface ExperienceResolution {
  experienceVersion: ExperienceVersion;
  activityContractVersion: "generated-activity/v1" | "generated-activity/v2";
}

/**
 * D7-B2: Server-resolved eligibility decision for Learner Experience V2.
 * Fails closed to V1 whenever the tenant flag is off, the kill switch is active,
 * the client omits `learner_experience_v2: true`, or the lesson is homework mode.
 */
export function resolveExperienceVersion(input: ExperienceResolutionInput): ExperienceResolution {
  if (
    input.tenantEnabled === true &&
    !input.killSwitchActive &&
    !input.isHomework &&
    clientSupportsLearnerExperienceV2(input.clientCapabilities)
  ) {
    return {
      experienceVersion: "v2",
      activityContractVersion: "generated-activity/v2",
    };
  }
  return {
    experienceVersion: "v1",
    activityContractVersion: "generated-activity/v1",
  };
}

/**
 * D7-B2: Read the pinned `experienceVersion` from a lessonShell object or a
 * sessionData record (`sessionData.lessonShell`). Defaults to `"v1"` when
 * absent on pre-existing rows so mid-lesson flag flips never mutate an active session.
 */
export function pinnedExperienceVersion(shellOrSessionData: unknown): ExperienceVersion {
  if (!shellOrSessionData || typeof shellOrSessionData !== "object") return "v1";
  const record = shellOrSessionData as Record<string, unknown>;
  if (record.experienceVersion === "v2") return "v2";
  if (record.experienceVersion === "v1") return "v1";
  const nested = record.lessonShell;
  if (nested && typeof nested === "object" && (nested as Record<string, unknown>).experienceVersion === "v2") {
    return "v2";
  }
  return "v1";
}

export function isSessionExperienceV2(shellOrSessionData: unknown): boolean {
  return pinnedExperienceVersion(shellOrSessionData) === "v2";
}

/** One support as the learner client sees it. */
export interface LessonSupportWire {
  key: SupportKey;
  level: SupportLevel;
  /** Plain label ("Words read aloud"); never a clinical term. */
  label: string;
  /** Approved accommodations never fade with instructional prompts. */
  fadeable: false;
  /** valid | declared_change | not_applicable for THIS task. */
  taskValidity: SupportTaskValidity;
  state: SupportDeliveryState;
  route: SupportRoute | null;
  verification: SupportVerification;
  /** The approved equivalent standing in, when one does ("An adult reads the on-screen words aloud"). */
  equivalent: string | null;
}

/** `PrepareLessonResponse.supports` — present on ready/resume/support_unavailable. */
export interface LessonSupportsWire {
  /** "support-requirements/1" */
  requirementsVersion: string;
  /** "support-readiness/1" */
  readinessVersion: string;
  /** "support-conformance-policy/1" */
  policyVersion: string;
  /** Session-scoped revision of this support plan; echo it on answers (`pins.supportsRevision`). */
  revision: number;
  /** approved | none_on_file — the governing-profile outcome the supports were read under. */
  governingProfileStatus: "approved" | "none_on_file";
  readiness: {
    status: SupportReadinessStatus;
    reasonCodes: SupportReadinessReasonCode[];
    recoveryActions: SupportRecoveryAction[];
  };
  supports: LessonSupportWire[];
  /** Response methods the task accepts, required input method first. Never a restriction list. */
  compatibleResponseMethods: string[];
  /** Capabilities the server could not verify and asks the client to declare/report. */
  capabilityReportRequested: ClientCapability[];
  /** True when at least one required support had no catalog meaning (adults review it). */
  unmappedRequiredSupport: boolean;
}

/** POST /api/learning/lesson-shell/:sessionId/support-delivery */
export const supportDeliveryReportSchema = z
  .object({
    supportKey: z.enum(SUPPORT_KEYS),
    state: z.enum(CLIENT_SUPPORT_DELIVERY_STATES),
    /** Required when state = unavailable; always an access/system fact. */
    cause: z.enum(SUPPORT_UNAVAILABLE_CAUSES).optional(),
    stepId: z.string().min(1).max(120).optional(),
    /** The support-plan revision the client was rendering (stale reports are recorded, never applied over a newer plan). */
    supportsRevision: z.number().int().min(0),
    clientEventId: z.string().min(1).max(120),
    surface: z.enum(["web", "phone", "tablet", "pad"]).optional(),
  })
  .strict()
  .superRefine((r, ctx) => {
    if (r.state === "unavailable" && !r.cause) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "cause is required when a support is reported unavailable" });
    }
    if (r.state !== "unavailable" && r.cause) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "cause is only accepted with state=unavailable" });
    }
  });
export type SupportDeliveryReport = z.infer<typeof supportDeliveryReportSchema>;

/** Response of the support-delivery route. */
export interface SupportDeliveryReportResponse {
  accepted: boolean;
  duplicate: boolean;
  /** True when the report targeted an older plan revision: recorded for attribution, not applied. */
  stale: boolean;
  supportsRevision: number;
  /** Required supports currently reported unavailable — answers given meanwhile are access barriers, never misses. */
  activeBarriers: SupportKey[];
  recovery: {
    /** support_unavailable while any REQUIRED support is down; otherwise none. */
    state: "none" | "support_unavailable";
    actions: SupportRecoveryAction[];
    /** Work in the session is preserved; nothing was reset. */
    workPreserved: true;
  };
}

/** POST /api/learning/lesson-shell/:sessionId/reconcile (safe-boundary profile reconciliation). */
export interface SupportReconcileResponse {
  sessionId: string;
  profileStatus: "approved" | "none_on_file" | "authority_withdrawn" | "temporarily_unavailable";
  profileRevisionChanged: boolean;
  /** The support plan now in force (revision bumped iff it changed). */
  supports: LessonSupportsWire | null;
  /** Queued/ready renditions invalidated because they no longer match the plan. */
  invalidatedMedia: number;
  /** Saved work is preserved; the next step renders with the new plan. */
  workPreserved: true;
}

/** Optional pins an answer carries so an old offline attempt stays attributable. */
export const answerPinsSchema = z
  .object({
    supportsRevision: z.number().int().min(0).optional(),
    planVersion: z.number().int().min(0).optional(),
    profileRevisionId: z.string().min(1).max(64).nullable().optional(),
  })
  .strict();
export type AnswerPins = z.infer<typeof answerPinsSchema>;
