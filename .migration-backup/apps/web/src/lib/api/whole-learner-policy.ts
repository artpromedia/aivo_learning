/**
 * District policy for sensitive whole-learner (health & SEL) content, and the
 * parent's per-topic consent — the client half of
 * `docs/redesign/whole-learner-district-policy.md` §6.
 *
 * Legal floors come from the jurisdiction's reviewed policy pack; a district
 * version may only tighten them, and the server is the authority on every
 * rule (this client never computes a legal outcome). Until identity-svc ships
 * the routes, a missing route (404) or an unconfigured service resolves to the
 * typed WHOLE_LEARNER_POLICY_NOT_LIVE error, and screens are hidden behind
 * WHOLE_LEARNER_POLICY_API_SHIPPED — never an empty or approved-looking
 * policy. An outage of a live service stays a retryable error.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export { WHOLE_LEARNER_POLICY_API_SHIPPED } from "./whole-learner-policy-shipped";

export const WHOLE_LEARNER_POLICY_STEP_UP_SCOPE = "config:update";
export const WHOLE_LEARNER_POLICY_NOT_LIVE = "WHOLE_LEARNER_POLICY_NOT_LIVE";

export const WHOLE_LEARNER_TOPICS = [
  "feelings_checkin",
  "mental_health_literacy",
  "human_growth_puberty",
  "relationships_sexual_health",
  "substance_use",
  "personal_safety_abuse_prevention",
] as const;
export type WholeLearnerTopic = (typeof WHOLE_LEARNER_TOPICS)[number];

/** Loosest → strictest. A district choice may only move right of its floor. */
export const WHOLE_LEARNER_CONSENT_MODES = [
  "notice_opt_out",
  "parent_opt_in_written",
  "parent_opt_in_separate",
  "not_permitted",
] as const;
export type WholeLearnerConsentMode = (typeof WHOLE_LEARNER_CONSENT_MODES)[number];

export const WHOLE_LEARNER_GRADE_BANDS = ["k2", "g35", "g68", "g912"] as const;
export type WholeLearnerGradeBand = (typeof WHOLE_LEARNER_GRADE_BANDS)[number];

export interface WholeLearnerCitation {
  authority: string;
  citation: string;
  url?: string | null;
}

export interface WholeLearnerTopicFloor {
  topic: WholeLearnerTopic;
  allowed: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
  parentInspectionRequired: boolean;
  crisisProtocolRequired: boolean;
  citations: WholeLearnerCitation[];
}

export interface WholeLearnerTopicChoice {
  topic: WholeLearnerTopic;
  enabled: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
}

export interface WholeLearnerCrisisProtocol {
  responderRole: string;
  hours: string;
  afterHoursFallback: string;
}

export type WholeLearnerPolicyState = "proposed" | "active" | "superseded" | "revoked" | "rejected";

export interface WholeLearnerActor {
  id: string;
  name: string;
}

export interface WholeLearnerPolicyVersion {
  id: string;
  version: number;
  state: WholeLearnerPolicyState;
  topics: WholeLearnerTopicChoice[];
  crisisProtocol: WholeLearnerCrisisProtocol | null;
  boardPolicyRef: string | null;
  proposedBy: WholeLearnerActor;
  proposedAt: string;
  decidedBy?: WholeLearnerActor | null;
  decidedAt?: string | null;
  effectiveFrom?: string | null;
}

export interface WholeLearnerPolicyPack {
  id: string;
  version: string;
  /** draft | legal_review | approved | scheduled | active | rolled_back | retired */
  state: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface WholeLearnerPolicyView {
  /** Null when the district's location isn't on record (nothing is served). */
  jurisdiction: { country: string; subdivision: string | null; label: string } | null;
  pack: WholeLearnerPolicyPack | null;
  floors: WholeLearnerTopicFloor[];
  active: WholeLearnerPolicyVersion | null;
  pending: WholeLearnerPolicyVersion | null;
  viewerId: string;
}

export interface WholeLearnerPolicyProposalInput {
  topics: WholeLearnerTopicChoice[];
  crisisProtocol: WholeLearnerCrisisProtocol | null;
  boardPolicyRef: string;
  titleIvFunded: boolean;
  dpiaOnFile: boolean;
  attestation: true;
}

const SVC = "identity";
const POLICY_PATH = "/api/district/whole-learner/policy";

function notLive<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: { code: WHOLE_LEARNER_POLICY_NOT_LIVE, message: "The policy service is unavailable", ref: "AIVO-WL-POLICY" },
  });
}

/** 404 (route not deployed) and SERVICE_UNCONFIGURED both mean "not live". */
function liveOrNot<T>(r: Result<T>): Result<T> {
  if (r.status === "error" && (r.error?.code === "SVC_404" || r.error?.code === "SERVICE_UNCONFIGURED")) {
    return { status: "error", error: { code: WHOLE_LEARNER_POLICY_NOT_LIVE, message: r.error?.message, ref: "AIVO-WL-POLICY" } };
  }
  return r;
}

export function isWholeLearnerPolicyNotLive(r: Result<unknown>): boolean {
  return r.status === "error" && r.error?.code === WHOLE_LEARNER_POLICY_NOT_LIVE;
}

export function isWholeLearnerStepUpRequired(r: Result<unknown>): boolean {
  return r.status === "error" && r.error?.code === "STEP_UP_REQUIRED";
}

/** True when `mode` is at least as strict as `floor`. */
export function atLeastAsStrict(mode: WholeLearnerConsentMode, floor: WholeLearnerConsentMode): boolean {
  return WHOLE_LEARNER_CONSENT_MODES.indexOf(mode) >= WHOLE_LEARNER_CONSENT_MODES.indexOf(floor);
}

export async function getWholeLearnerPolicy(): Promise<Result<WholeLearnerPolicyView>> {
  return liveOrNot(await viaService<WholeLearnerPolicyView, WholeLearnerPolicyView>(SVC, POLICY_PATH, (w) => w, notLive));
}

export async function listWholeLearnerPolicyHistory(): Promise<Result<WholeLearnerPolicyVersion[]>> {
  return liveOrNot(
    await viaService<{ versions: WholeLearnerPolicyVersion[] }, WholeLearnerPolicyVersion[]>(
      SVC,
      `${POLICY_PATH}/history`,
      (w) => (Array.isArray(w?.versions) ? w.versions : []),
      notLive,
    ),
  );
}

function stepUpHeaders(stepUpToken?: string | null): Record<string, string> | undefined {
  return stepUpToken ? { "x-step-up-token": stepUpToken } : undefined;
}

export async function proposeWholeLearnerPolicy(
  input: WholeLearnerPolicyProposalInput,
  stepUpToken?: string | null,
): Promise<Result<WholeLearnerPolicyVersion>> {
  return liveOrNot(
    await viaServiceWrite<WholeLearnerPolicyVersion, WholeLearnerPolicyVersion>(
      SVC,
      `${POLICY_PATH}/proposals`,
      { method: "POST", body: input, headers: stepUpHeaders(stepUpToken), contractErrors: true },
      (w) => w,
      notLive,
    ),
  );
}

export async function decideWholeLearnerProposal(
  proposalId: string,
  decision: "approve" | "reject",
  approverName: string,
  stepUpToken?: string | null,
): Promise<Result<WholeLearnerPolicyVersion>> {
  return liveOrNot(
    await viaServiceWrite<WholeLearnerPolicyVersion, WholeLearnerPolicyVersion>(
      SVC,
      `${POLICY_PATH}/proposals/${encodeURIComponent(proposalId)}/${decision}`,
      { method: "POST", body: { approverName }, headers: stepUpHeaders(stepUpToken), contractErrors: true },
      (w) => w,
      notLive,
    ),
  );
}

export async function revokeWholeLearnerPolicy(stepUpToken?: string | null): Promise<Result<WholeLearnerPolicyVersion>> {
  return liveOrNot(
    await viaServiceWrite<WholeLearnerPolicyVersion, WholeLearnerPolicyVersion>(
      SVC,
      `${POLICY_PATH}/revoke`,
      { method: "POST", body: {}, headers: stepUpHeaders(stepUpToken), contractErrors: true },
      (w) => w,
      notLive,
    ),
  );
}

// ── Parent consent ─────────────────────────────────────────────────────────

export type WholeLearnerConsentState =
  | "granted"
  | "not_granted"
  | "included_unless_opted_out"
  | "opted_out"
  | "rights_transferred";

export interface WholeLearnerTopicConsent {
  topic: WholeLearnerTopic;
  /** False when the learner's school doesn't offer the topic. */
  offered: boolean;
  consentMode: WholeLearnerConsentMode | null;
  state: WholeLearnerConsentState | null;
  /** District policy version the decision binds to (sent back on write). */
  policyVersion: string | null;
  /** Relative app path for the PPRA inspection view, when the topic is offered. */
  materialsHref: string | null;
}

const familyPath = (learnerId: string) => `/api/family/learners/${encodeURIComponent(learnerId)}/whole-learner/consents`;

export async function getWholeLearnerConsents(learnerId: string): Promise<Result<WholeLearnerTopicConsent[]>> {
  return liveOrNot(
    await viaService<{ topics: WholeLearnerTopicConsent[] }, WholeLearnerTopicConsent[]>(
      "family",
      familyPath(learnerId),
      (w) => (Array.isArray(w?.topics) ? w.topics : []),
      notLive,
    ),
  );
}

export async function setWholeLearnerConsent(
  learnerId: string,
  topic: WholeLearnerTopic,
  granted: boolean,
  policyVersion: string,
): Promise<Result<WholeLearnerTopicConsent>> {
  return liveOrNot(
    await viaServiceWrite<WholeLearnerTopicConsent, WholeLearnerTopicConsent>(
      "family",
      familyPath(learnerId),
      { method: "PUT", body: { topic, granted, policyVersion }, contractErrors: true },
      (w) => w,
      notLive,
    ),
  );
}
