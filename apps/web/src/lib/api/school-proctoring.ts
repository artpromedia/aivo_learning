/**
 * Client API for Discovery school proctoring policy + staff entry state
 * (BD-2 backend contract ledger §1.1 & §2.4):
 *
 *   • GET / PUT /api/assessments/baseline/:learnerId/requirements
 *   • GET       /api/baseline/:learnerId/state
 *
 * Critical PUT slice invariant:
 *   `PUT /requirements` replaces ONLY the caller's managed slice (`source ===
 *   "district"` for `DISTRICT_ADMIN`, `source === "school"` for campus callers)
 *   and carries every other source's rows forward verbatim. Flipping
 *   `schoolProctoring` without re-sending the caller's existing rows would drop
 *   those rows — `districtRequirementSliceToSpecs` extracts and sanitizes them
 *   for Fastify's `additionalProperties: false` schema.
 */
import type { ID, Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";
import { ASSESSMENT_CAPABILITY_DENIED } from "./baseline-new";

export type SchoolProctoringValue = "not_permitted" | "permitted";

export interface BaselineRequirementRow {
  id: string;
  evidenceType: string;
  relationshipRole: string | null;
  relationshipId: string | null;
  assessorUserId: string | null;
  requirementScope: string | null;
  discipline: string | null;
  subject: string | null;
  required: boolean;
  dueAt: string | null;
  source: string;
  waiverAllowed: boolean;
  waived?: boolean;
  waivedAt?: string | null;
  waiverReason?: string | null;
  reinstatedAt?: string | null;
}

export interface BaselineRequirementSpecWire {
  evidenceType: string;
  relationshipRole?: string;
  relationshipId?: string;
  assessorUserId?: string;
  requirementScope?: string;
  discipline?: string;
  subject?: string;
  required?: boolean;
  dueAt?: string;
  waiverAllowed?: boolean;
}

export interface BaselineRequirementSetSummary {
  id: string;
  version: number;
  status: string;
  source: string;
  startGate: "strict" | "advisory" | string;
  finalizeGate?: string;
  allowParentWaiver: boolean;
  schoolProctoring: SchoolProctoringValue;
  policyHash: string;
  supersedesId: string | null;
  activatedAt?: string | null;
}

export interface BaselineRequirementsResponse {
  learnerId: string;
  changed?: boolean;
  requirementSet: BaselineRequirementSetSummary;
  requirements: BaselineRequirementRow[];
}

export type CanonicalDiscoveryRunState =
  | "waiting"
  | "startable"
  | "in_progress"
  | "paused"
  | "ready_to_finalize"
  | "finalize_blocked"
  | "finalized"
  | "reviewed"
  | "superseded";

export interface DiscoveryRunStateWire {
  projectionVersion: string;
  learnerId: string;
  state: CanonicalDiscoveryRunState;
  sessionId: string | null;
  evaluatedAt: string;
}

/**
 * Privacy-filtered staff entry posture derived from `GET /api/baseline/:id/state`.
 *
 * Notice what is intentionally OMITTED from every variant:
 *   • `blockedReason` and `blockerCodes` (staff never see family consent details
 *     or whether another adult owes an instrument).
 *   • `profileVersion` and `profileRevisionId` (staff never see profile levels
 *     or scores).
 */
export type StaffDiscoveryEntryPosture =
  | { kind: "startable" }
  | { kind: "in_progress"; sessionId: string | null }
  | { kind: "not_permitted" }
  | { kind: "waiting" }
  | { kind: "completed" }
  | { kind: "out_of_scope" }
  | { kind: "error"; retryable: boolean };

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNCONFIGURED",
      message: "Assessment service is not available.",
      ref: "AIVO-SP-503",
    },
  });
}

/**
 * Convert stored `source === "district"` rows into Fastify's strict PUT schema
 * (`additionalProperties: false`; optional string properties must be omitted
 * rather than sent as `null`).
 */
export function districtRequirementSliceToSpecs(
  rows: readonly BaselineRequirementRow[],
): BaselineRequirementSpecWire[] {
  return rows
    .filter((r) => r.source === "district")
    .map((r) => {
      const spec: BaselineRequirementSpecWire = {
        evidenceType: r.evidenceType,
        required: r.required !== false,
        waiverAllowed: r.waiverAllowed !== false,
      };
      if (r.relationshipRole) spec.relationshipRole = r.relationshipRole;
      if (r.relationshipId) spec.relationshipId = r.relationshipId;
      if (r.assessorUserId) spec.assessorUserId = r.assessorUserId;
      if (r.requirementScope) spec.requirementScope = r.requirementScope;
      if (r.discipline) spec.discipline = r.discipline;
      if (r.subject) spec.subject = r.subject;
      if (r.dueAt) {
        const parsed = new Date(r.dueAt);
        spec.dueAt = Number.isNaN(parsed.getTime()) ? r.dueAt : parsed.toISOString();
      }
      return spec;
    });
}

export async function getBaselineRequirements(
  learnerId: ID,
): Promise<Result<BaselineRequirementsResponse>> {
  return viaService<BaselineRequirementsResponse, BaselineRequirementsResponse>(
    "assessment",
    `/api/assessments/baseline/${encodeURIComponent(learnerId)}/requirements`,
    (w) => ({
      learnerId: w.learnerId,
      requirementSet: {
        ...w.requirementSet,
        schoolProctoring:
          w.requirementSet?.schoolProctoring === "permitted" ? "permitted" : "not_permitted",
      },
      requirements: Array.isArray(w.requirements) ? w.requirements : [],
    }),
    () => unavailable<BaselineRequirementsResponse>(),
  );
}

/**
 * Toggle `schoolProctoring` for a learner while preserving every existing
 * `source === "district"` requirement row on the active set.
 */
export async function updateDistrictSchoolProctoring(
  learnerId: ID,
  currentRequirements: readonly BaselineRequirementRow[],
  schoolProctoring: SchoolProctoringValue,
): Promise<Result<BaselineRequirementsResponse>> {
  const requirements = districtRequirementSliceToSpecs(currentRequirements);
  return viaServiceWrite<BaselineRequirementsResponse, BaselineRequirementsResponse>(
    "assessment",
    `/api/assessments/baseline/${encodeURIComponent(learnerId)}/requirements`,
    {
      method: "PUT",
      body: {
        requirements,
        schoolProctoring,
      },
    },
    (w) => ({
      learnerId: w.learnerId,
      changed: w.changed,
      requirementSet: {
        ...w.requirementSet,
        schoolProctoring:
          w.requirementSet?.schoolProctoring === "permitted" ? "permitted" : "not_permitted",
      },
      requirements: Array.isArray(w.requirements) ? w.requirements : [],
    }),
    () => unavailable<BaselineRequirementsResponse>(),
  );
}

/** Raw read of `GET /api/baseline/:learnerId/state` (strips adult blocker details in adapt). */
export async function getBaselineDiscoveryState(
  learnerId: ID,
): Promise<Result<DiscoveryRunStateWire>> {
  return viaService<DiscoveryRunStateWire, DiscoveryRunStateWire>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/state`,
    (w) => ({
      projectionVersion: w.projectionVersion,
      learnerId: w.learnerId,
      state: w.state,
      sessionId: w.sessionId ?? null,
      evaluatedAt: w.evaluatedAt,
    }),
    () => unavailable<DiscoveryRunStateWire>(),
  );
}

/**
 * Pure classifier mapping `getBaselineDiscoveryState` into the 5 staff entry
 * states (plus completed / transient error). Exported for unit testing.
 */
export function classifyStaffEntryState(res: Result<DiscoveryRunStateWire>): StaffDiscoveryEntryPosture {
  if (res.status === "error") {
    const code = res.error?.code;
    if (code === ASSESSMENT_CAPABILITY_DENIED) {
      return { kind: "not_permitted" };
    }
    if (
      code === "SVC_403" ||
      code === "SVC_404" ||
      code === "access_revoked" ||
      code === "relationship_not_found" ||
      code === "learner_not_permitted"
    ) {
      return { kind: "out_of_scope" };
    }
    return { kind: "error", retryable: true };
  }

  const state = res.data?.state;
  switch (state) {
    case "startable":
      return { kind: "startable" };
    case "in_progress":
    case "paused":
    case "ready_to_finalize":
      return { kind: "in_progress", sessionId: res.data?.sessionId ?? null };
    case "waiting":
    case "finalize_blocked":
      return { kind: "waiting" };
    case "finalized":
    case "reviewed":
      return { kind: "completed" };
    case "superseded":
    default:
      return { kind: "waiting" };
  }
}

/** Generate a fresh idempotent `operationId` matching `^[A-Za-z0-9._:-]{8,64}$`. */
export function makeBaselineOperationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `op-${crypto.randomUUID()}`;
  }
  return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
