/**
 * Staff IEP (W4) — additional canonical-plane client calls.
 *
 * `@/lib/api/iepCanonical` is the shared typed client for the canonical
 * plane; the routes below exist in `services/iep-svc` but have no function
 * there yet (signature capture/list, the activation gate, consent request,
 * plan lifecycle transition, and the draft-section authoring writes). They
 * are kept HERE — in a directory owned by the W4 staff-IEP screens — so a
 * parallel change to the shared client cannot conflict; the transport is an
 * exact behavioral clone of `iepCanonical.ts`'s `callCanonical` (same
 * dedicated proxy, same 410 handling, same error envelope discipline).
 *
 * Every function is a thin wrapper over a REAL iep-svc route:
 *   - POST /versions/:id/signatures  (409 `version_hash_mismatch` when the
 *     presented hash no longer matches `sped_iep_versions.content_hash`)
 *   - GET  /versions/:id/signatures
 *   - POST /plans/:id/activate       (dryRun:true = the activation-gate READ;
 *     a blocked real activation returns the same full report, never a
 *     silent failure)
 *   - POST /learners/:id/consents    (staff REQUEST only — deciding stays
 *     guardian-only server-side, `requireConsentDecisionAuthority`)
 *   - POST /plans/:id/transition     (legal-transition whitelist server-side)
 *   - present-level / goal draft writes (409 `version_not_draft` once the
 *     version leaves draft — content is frozen)
 */
import type { Result } from "@/lib/contracts/types";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import type {
  CanonicalPlanWire,
  CanonicalVersionSummaryWire,
  ConsentWire,
} from "@/lib/api/iepCanonical";

const PROXY = "/api/iep-canonical";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function callCanonical<T>(path: string, init?: { method?: Method; body?: unknown; ifMatch?: string }): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(`${PROXY}${path}`), {
      method: init?.method ?? "GET",
      headers: {
        accept: "application/json",
        ...(init?.body !== undefined ? { "content-type": "application/json" } : {}),
        ...authHeaders(),
        ...(init?.method === "PATCH" && init.ifMatch ? { "If-Match": `"${init.ifMatch}"` } : {}),
      },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    return {
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "Could not reach the canonical IEP plane.", ref: "AIVO-IEP-CANONICAL-502" },
    };
  }

  const raw = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.ok) return { status: "success", data: raw as T };

  if (res.status === 410) {
    const errObj = raw?.error;
    const detail =
      (typeof raw?.detail === "string" && raw.detail) ||
      (typeof errObj === "string" && errObj) ||
      "This canonical route has been retired.";
    return {
      status: "error",
      error: { code: "IEP_CANONICAL_RETIRED", message: detail, ref: "AIVO-IEP-CANONICAL-410", details: raw ?? undefined },
    };
  }

  const errField = raw?.error;
  if (errField && typeof errField === "object") {
    const e = errField as { code?: string; message?: string; ref?: string };
    return {
      status: "error",
      error: {
        code: e.code ?? `SVC_${res.status}`,
        message: e.message ?? "Request failed",
        ref: e.ref ?? `AIVO-IEP-CANONICAL-${res.status}`,
      },
    };
  }

  const message = typeof errField === "string" ? errField : "Request failed";
  const code = typeof raw?.code === "string" ? raw.code : `SVC_${res.status}`;
  return {
    status: "error",
    error: { code, message, ref: `AIVO-IEP-CANONICAL-${res.status}`, details: raw ?? undefined },
  };
}

/**
 * True for a REAL permission denial from the canonical plane (iep-svc 403
 * `Forbidden` — which also emits the hash-chained `IEP_ACCESS_DENIED` audit
 * event server-side — or the BFF's own permission gate). Distinct from
 * `isCanonicalNotEnabled` (tenant not cut over), which is not a denial.
 */
export function isPermissionDenied(error: { code: string; ref?: string } | undefined): boolean {
  if (!error) return false;
  if (error.code === "IEP_CANONICAL_NOT_ENABLED") return false;
  return error.code === "SVC_403" || error.code === "FORBIDDEN" || error.ref === "AIVO-IEP-CANONICAL-403";
}

/* ------------------------------- Signatures ------------------------------- */

/** Raw `sped_signatures` row (`services/iep-svc/src/routes/signatures.ts`). ip/UA travel only as hashes and are not surfaced here. */
export interface SignatureRowWire {
  id: string;
  versionId: string;
  /** The exact content hash this signature bound to at signing time. */
  versionHash: string;
  signerPersonId: string;
  signerRole: string;
  authorityBasis: string;
  intent: "agreement" | "attendance" | "receipt" | "consent" | string;
  /** A signature is never consent unless the signed language says so — this flag is explicit, never inferred. */
  consentEstablishing: boolean;
  signedText: string;
  signatureKind: "typed" | "drawn" | "external_esign" | string;
  typedName: string | null;
  signedAt: string;
  validity: "valid" | "voided" | string;
  stepUpVerified: boolean;
}

export function listVersionSignatures(versionId: string): Promise<Result<SignatureRowWire[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/signatures`);
}

export interface CreateSignatureInput {
  signerRole: string;
  intent: "agreement" | "attendance" | "receipt" | "consent";
  /** Only true when the signed language itself establishes consent — never defaulted on. */
  consentEstablishing?: boolean;
  signedText: string;
  signatureKind: "typed";
  typedName: string;
  /** MUST be the content hash the signer was shown; a stale hash is a 409 `version_hash_mismatch`, rendered verbatim. */
  versionHash: string;
}

/**
 * Captures the CALLER's own signature. Authority is resolved server-side
 * (ACTIVE team membership matching `signerRole`, or the verified guardian
 * relationship) — 403 `no_signing_authority` otherwise. Never call this on
 * anyone else's behalf; staff cannot sign for a guardian.
 */
export function createVersionSignature(versionId: string, input: CreateSignatureInput): Promise<Result<SignatureRowWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/signatures`, { method: "POST", body: input });
}

/* ------------------------------- Activation ------------------------------- */

/** One activation-gate check (`ComplianceFinding` from `domain/compliance/evaluate.ts`). */
export interface ActivationCheckWire {
  ruleId: string;
  ruleLayer: string;
  severity: "blocking" | "required" | "advisory" | string;
  passed: boolean;
  finding?: string;
}

/**
 * A structured readiness blocker (design handoff Surface E / GateChecklist):
 * the server names the owning authoring section so the UI can deep-link to
 * it. `code` is stable; `summary` is the item's own label, never narrative.
 */
export interface ReadinessBlockerWire {
  code: "responsibility_missing" | string;
  ruleId: string;
  subjectKind: string;
  subjectId: string;
  summary: string;
  section: "accommodations" | "services" | "goals" | string;
  action: "responsibility.assign" | string;
}

/** Activation receipt — actor, authority basis, timestamp, id (design Deliverable 7). */
export interface ActivationReceiptWire {
  id: string;
  actorId: string;
  authorityBasis: string | null;
  policyVersion: string;
  at: string | null;
  contentHash: string;
  responsibilitiesDelivered: number;
}

export interface ActivationReportWire {
  canActivate: boolean;
  checks: ActivationCheckWire[];
  /** Present when the service evaluated implementation coverage (dry run and real). */
  readinessBlockers?: ReadinessBlockerWire[];
  implementation?: { liveResponsibilityCount: number; namedProviderAssignments: number; uncoveredCount: number };
  plan: CanonicalPlanWire | null;
  version: CanonicalVersionSummaryWire | null;
  /** Only on a successful real activation. */
  receipt?: ActivationReceiptWire;
}

/**
 * The activation-gate READ: `POST /plans/:id/activate` with `dryRun:true`
 * returns the full check report and never activates anything.
 */
export function evaluateActivationGate(planId: string): Promise<Result<ActivationReportWire>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/activate`, { method: "POST", body: { dryRun: true } });
}

/**
 * The ONLY draft → active path, human-triggered. A failing gate returns the
 * full report with `canActivate:false` — the server never activates past a
 * blocked check and this client never pretends it did.
 */
export function activatePlan(planId: string, meetingId?: string): Promise<Result<ActivationReportWire>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/activate`, {
    method: "POST",
    body: meetingId ? { meetingId } : {},
  });
}

/* -------------------------------- Consents -------------------------------- */

export interface RequestConsentInput {
  kind:
    | "initial_evaluation"
    | "reevaluation"
    | "initial_services"
    | "amendment"
    | "records_release"
    | "excusal"
    | "medicaid_billing";
  /** The exact consent text the guardian will see and decide on — stored verbatim. */
  consentText: string;
  planId?: string;
  versionId?: string;
  /**
   * A08 — the recommendation this consent is bound to. For an `amendment`
   * driven by a recommendation the server REQUIRES this link (and validates it
   * belongs to the learner/plan/base version); a generic amendment consent
   * with no binding can no longer advance the intended change. Pass the
   * recommendation id and set `versionId` to its base version.
   */
  linkedRecommendationId?: string;
  language?: string;
}

/**
 * Staff REQUEST a consent; only the guardian (or the eligible student after
 * rights transfer) can decide it. There is no staff decide/override call in
 * this module on purpose.
 */
export function requestConsent(learnerId: string, input: RequestConsentInput): Promise<Result<ConsentWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/consents`, { method: "POST", body: input });
}

/* --------------------------- Plan lifecycle -------------------------------- */

export interface TransitionInput {
  toState: string;
  reason: string;
  expectedFromState?: string;
  versionId?: string;
}

/** `POST /plans/:id/transition` — validated against the server's legal-transition whitelist; an illegal move is rejected, never coerced. */
export function transitionPlan(planId: string, input: TransitionInput): Promise<Result<CanonicalPlanWire>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/transition`, { method: "POST", body: input });
}

/* --------------------- Draft authoring: present levels --------------------- */

/** Raw `sped_present_levels` row (`routes/version-sections.ts`). */
export interface PresentLevelWire {
  updatedAt?: string | null;
  id: string;
  versionId: string;
  learnerId: string;
  area: string;
  narrative: string;
  generalCurriculumImpact?: string | null;
  strengths: string[];
  needs: string[];
  parentInput?: string | null;
  learnerInput?: string | null;
  evidence: unknown[];
}

export function listVersionPresentLevels(versionId: string): Promise<Result<PresentLevelWire[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/present-levels`);
}

export function createPresentLevel(
  versionId: string,
  input: { area: string; narrative: string },
): Promise<Result<PresentLevelWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/present-levels`, { method: "POST", body: input });
}

/** 409 `version_not_draft` once the owning version leaves draft — rendered as the real read-only state, never retried silently. */
export function updatePresentLevel(
  id: string,
  input: Partial<{ area: string; narrative: string }>,
  ifMatch?: string,
): Promise<Result<PresentLevelWire>> {
  return callCanonical(`/present-levels/${encodeURIComponent(id)}`, { method: "PATCH", body: input, ifMatch });
}

/* -------------------------- Draft authoring: goals -------------------------- */

export interface GoalStandardRefWire {
  framework: string;
  code: string;
  description?: string;
}

export interface GoalSkillRefWire {
  skillGraphId: string;
  skillId: string;
}

/** Raw `sped_goals` row as returned by the version-scoped list (`routes/goals.ts`). */
export interface VersionGoalWire {
  updatedAt?: string | null;
  id: string;
  versionId: string;
  learnerId: string;
  statement: string;
  domain: string;
  baselineStatement: string;
  targetStatement: string;
  measurementPlanId: string | null;
  objectivesRequired: boolean;
  standardRefs?: GoalStandardRefWire[];
  skillRefs?: GoalSkillRefWire[];
}

export function listVersionGoals(versionId: string): Promise<Result<VersionGoalWire[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/goals`);
}

export interface CreateVersionGoalInput {
  statement: string;
  domain: string;
  baselineStatement: string;
  targetStatement: string;
  standardRefs?: GoalStandardRefWire[];
  skillRefs?: GoalSkillRefWire[];
  objectivesRequired?: boolean;
}

export function createVersionGoal(
  versionId: string,
  input: CreateVersionGoalInput,
): Promise<Result<VersionGoalWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/goals`, { method: "POST", body: input });
}

/** 409 `version_not_draft` once the owning version leaves draft. */
export function updateVersionGoal(
  goalId: string,
  input: Partial<CreateVersionGoalInput>,
  ifMatch?: string,
): Promise<Result<VersionGoalWire>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}`, { method: "PATCH", body: input, ifMatch });
}

/* --------------------- Draft authoring: accommodations ---------------------- */

/** Raw `sped_accommodations` row (`routes/version-supports.ts`). */
export interface AccommodationWire {
  updatedAt?: string | null;
  id: string;
  versionId: string;
  learnerId: string;
  name: string;
  description: string;
  contexts?: string[];
  context?: string[];
  frequency?: string | null;
  settings?: string[];
  supportTokens?: string[];
  unmapped?: boolean;
  confirmationStatus?: "confirmed" | "declined" | "pending" | null;
  confirmedAt?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  agentReviewedAt?: string | null;
  agentBatch?: string | null;
}

export interface AccommodationWriteInput {
  name: string;
  description: string;
  context?: string[];
  frequency?: string | null;
  settings?: string[];
}

export function listVersionAccommodations(versionId: string): Promise<Result<AccommodationWire[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/accommodations`);
}

export function createVersionAccommodation(
  versionId: string,
  input: AccommodationWriteInput,
): Promise<Result<AccommodationWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/accommodations`, { method: "POST", body: input });
}

export function updateAccommodation(
  id: string,
  input: Partial<AccommodationWriteInput>,
  ifMatch?: string,
): Promise<Result<AccommodationWire>> {
  return callCanonical(`/accommodations/${encodeURIComponent(id)}`, { method: "PATCH", body: input, ifMatch });
}

export function deleteAccommodation(id: string): Promise<Result<{ deleted: boolean }>> {
  return callCanonical(`/accommodations/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ------------------- Draft authoring: service prescriptions ----------------- */

/** Raw `sped_service_prescriptions` row (`routes/service-prescriptions.ts`). */
export interface ServicePrescriptionRowWire {
  id: string;
  versionId: string;
  learnerId: string;
  serviceType: string;
  category: "special_education" | "related_service" | "supplementary";
  providerRole: string;
  providerId?: string | null;
  frequencyCount: number;
  frequencyPeriod: "daily" | "weekly" | "biweekly" | "monthly";
  sessionMinutes: number;
  location: string;
  groupSize: "individual" | "small_group" | "class";
  startDate: string;
  endDate: string;
  goalIds?: string[];
}

export interface CreateServicePrescriptionInput {
  serviceType: string;
  category: "special_education" | "related_service" | "supplementary";
  providerRole: string;
  providerId?: string;
  frequencyCount: number;
  frequencyPeriod: "daily" | "weekly" | "biweekly" | "monthly";
  sessionMinutes: number;
  location: string;
  groupSize: "individual" | "small_group" | "class";
  startDate: string;
  endDate: string;
  goalIds?: string[];
}

export function listVersionServicePrescriptions(versionId: string): Promise<Result<ServicePrescriptionRowWire[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/service-prescriptions`);
}

export function createVersionServicePrescription(
  versionId: string,
  input: CreateServicePrescriptionInput,
): Promise<Result<ServicePrescriptionRowWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/service-prescriptions`, { method: "POST", body: input });
}

/* ----------------------- Draft authoring: placements ------------------------ */

/** Raw `sped_placements` row (`routes/version-sections.ts`). */
export interface PlacementWire {
  id: string;
  versionId: string;
  learnerId: string;
  placementDescription: string;
  lreStatement: string;
  generalEducationPercent?: number | null;
  nonparticipationExplanation: string;
}

export interface PlacementWriteInput {
  placementDescription: string;
  lreStatement: string;
  generalEducationPercent?: number;
  nonparticipationExplanation: string;
}

export function listVersionPlacements(versionId: string): Promise<Result<PlacementWire[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/placements`);
}

export function createVersionPlacement(
  versionId: string,
  input: PlacementWriteInput,
): Promise<Result<PlacementWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/placements`, { method: "POST", body: input });
}

export function updatePlacement(
  id: string,
  input: Partial<PlacementWriteInput>,
): Promise<Result<PlacementWire>> {
  return callCanonical(`/placements/${encodeURIComponent(id)}`, { method: "PATCH", body: input });
}

/* --------------------- Draft authoring: transition plans -------------------- */

/** Raw `sped_transition_plans` row (`routes/version-supports.ts`, singleton per version). */
export interface TransitionPlanRowWire {
  updatedAt?: string | null;
  id: string;
  versionId: string;
  learnerId: string;
  postsecondaryGoals: { area: string; goal: string }[];
  transitionServices: { service: string; provider?: string; timeline?: string }[];
  coursesOfStudy: string[];
  learnerVoiceText?: string | null;
  learnerVoiceRecordedAt?: string | null;
  ageOfMajorityRequiredBy?: string | null;
}

export interface TransitionPlanWriteInput {
  postsecondaryGoals?: { area: string; goal: string }[];
  transitionServices?: { service: string; provider?: string; timeline?: string }[];
  coursesOfStudy?: string[];
  ageOfMajorityRequiredBy?: string | null;
}

export function listVersionTransitionPlans(versionId: string): Promise<Result<TransitionPlanRowWire[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/transition-plans`);
}

export function createVersionTransitionPlan(
  versionId: string,
  input: TransitionPlanWriteInput,
): Promise<Result<TransitionPlanRowWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/transition-plans`, { method: "POST", body: input });
}

export function updateTransitionPlan(
  id: string,
  input: TransitionPlanWriteInput,
  ifMatch?: string,
): Promise<Result<TransitionPlanRowWire>> {
  return callCanonical(`/transition-plans/${encodeURIComponent(id)}`, { method: "PATCH", body: input, ifMatch });
}
