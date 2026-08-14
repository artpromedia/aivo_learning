/**
 * Ed-Fi Data Standard 6.1 Special Education Data Model (SEDM) — early-access
 * EXPORT adapter identity, versioning, and output-document shapes
 * (docs/iep-platform/INTEROPERABILITY_PLAN.md "Ed-Fi Special Education Data
 * Model (early access)").
 *
 * Verification status (say-so, not silent guessing — see the adapter's
 * module doc in `mapper.ts` for the full account):
 *   - `studentSpecialEducationProgramAssociations` is a long-established
 *     Ed-Fi resource (Special Education domain, stable since Data Standard
 *     2.1) — its EXISTENCE and general shape (student/program/education-
 *     organization references, IEP begin/end/review dates, a disability
 *     collection) are corroborated by Ed-Fi's public documentation. Its
 *     EXACT field-by-field JSON Schema for 6.1 specifically was not
 *     obtainable offline.
 *   - The five NEW SEDM 6.1 entities (IEP document, goals, service
 *     prescriptions, service delivery, IDEA events) are themselves
 *     Ed-Fi-confirmed as an EARLY ACCESS domain ("expected to evolve based
 *     on community feedback and should not be considered final" — Ed-Fi
 *     Alliance, "What's New — v6.1"); their exact resource/property names
 *     were not publicly resolvable offline at adapter-authoring time.
 *
 * Every resource/document type in this file therefore carries
 * `unverified_upstream_shape: true` in its metadata — see `ADAPTER_IDENTITY`
 * and `EDFI_SEDM_RESOURCE_NAMES` below. Nothing here is a guess presented as
 * fact: every candidate name/field is either a documented convention
 * (Ed-Fi's `{subject}{Object}Association` / `studentReference` /
 * `educationOrganizationReference` naming, stable since Data Standard v2)
 * applied honestly, or explicitly marked `candidate: true` with the
 * verification note that names it.
 */
import type {
  IdeaEvent,
  IepGoal,
  IepPlan,
  IepServiceDelivery,
  IepServicePrescription,
  IepVersion,
} from "@aivo/iep-contracts";

/* ---------------------------------------------------------------------- */
/* Adapter identity — pinned per version, never rewritten in place.        */
/* ---------------------------------------------------------------------- */

/** The Ed-Fi data-standard version this adapter version targets. PINNED. */
export const EDFI_DATA_STANDARD_VERSION = "6.1" as const;

/**
 * Adapter identity string, PINNED per adapter version (Interoperability
 * Plan constraint: "the data-standard version is pinned per adapter
 * version; upgrades ship as a new adapter version with mapping-diff review
 * — historical records are never rewritten"). Bump the trailing semver on
 * ANY mapping change; never mutate an already-shipped identity string.
 */
export const ADAPTER_IDENTITY = "edfi-sedm/6.1/adapter@1.0.0" as const;

/**
 * Mapping version recorded on every exchange receipt row (independent of
 * `ADAPTER_IDENTITY` so a pure mapping refinement — e.g. tightening a
 * passthrough rule — can version without necessarily being a new adapter
 * release). Same never-rewrite rule: historical receipts keep the mapping
 * version that was actually used to produce them.
 */
export const MAPPING_VERSION = "1.0.0" as const;

/* ---------------------------------------------------------------------- */
/* Ed-Fi surfaces this adapter targets.                                    */
/* ---------------------------------------------------------------------- */

export const EDFI_SEDM_SURFACES = [
  "IDEA_EVENTS",
  "STUDENT_IEP",
  "STUDENT_IEP_GOALS",
  "SERVICE_PRESCRIPTIONS",
  "SERVICE_DELIVERY",
] as const;
export type EdFiSedmSurface = (typeof EDFI_SEDM_SURFACES)[number];

/**
 * Candidate Ed-Fi resource (collection) names this adapter emits, one per
 * surface. `studentSpecialEducationProgramAssociations` is the established
 * pre-6.1 resource; the rest are SEDM 6.1 early-access candidates built from
 * Ed-Fi's documented naming convention, NOT copied from a verified schema —
 * see the module doc above and `verification` on {@link EdFiSedmDocumentMeta}.
 */
export const EDFI_SEDM_RESOURCE_NAMES: Record<EdFiSedmSurface, string> = {
  STUDENT_IEP: "studentSpecialEducationProgramAssociations",
  STUDENT_IEP_GOALS: "studentIndividualEducationPlanGoals",
  SERVICE_PRESCRIPTIONS: "studentSpecialEducationServicePrescriptions",
  SERVICE_DELIVERY: "studentSpecialEducationServiceDeliveries",
  IDEA_EVENTS: "studentIDEAEvents",
};

/**
 * `studentIndividualEducationPlans` is the second named resource the
 * INTEROPERABILITY_PLAN.md task calls out explicitly ("Student IEP (plan +
 * active version summary)" — "studentIndividualEducationPlans where defined
 * for 6.x early access"). It is emitted ALONGSIDE
 * `studentSpecialEducationProgramAssociations` for the STUDENT_IEP surface:
 * the association is the established consolidated-reporting resource: the
 * plan document below is the SEDM 6.1 early-access longitudinal one.
 */
export const EDFI_SEDM_IEP_PLAN_RESOURCE_NAME = "studentIndividualEducationPlans" as const;

/* ---------------------------------------------------------------------- */
/* Shared envelope every output document carries.                          */
/* ---------------------------------------------------------------------- */

/** Ed-Fi's standard natural-key student reference shape. */
export interface EdFiStudentReference {
  studentUniqueId: string;
}

/** Ed-Fi's standard natural-key education-organization reference shape. */
export interface EdFiEducationOrganizationReference {
  educationOrganizationId: string;
}

export interface EdFiVerificationNote {
  /** True for every document this adapter version produces (see module doc). */
  resourceExistenceConfirmed: boolean;
  /** Always false today — no field-level JSON Schema/XSD was obtained offline. */
  fieldShapeConfirmedOffline: boolean;
  /** Human-readable account of what was/was not verifiable, for the receipt/report. */
  note: string;
}

/**
 * Adapter/version/mapping metadata stamped on EVERY output document — the
 * `unverified_upstream_shape` marker the interoperability plan requires
 * whenever an exact upstream shape can't be verified offline.
 */
export interface EdFiSedmDocumentMeta {
  adapterIdentity: typeof ADAPTER_IDENTITY;
  dataStandardVersion: typeof EDFI_DATA_STANDARD_VERSION;
  mappingVersion: typeof MAPPING_VERSION;
  surface: EdFiSedmSurface;
  resourceName: string;
  /** Always true for this adapter version — see the module doc. */
  unverified_upstream_shape: true;
  verification: EdFiVerificationNote;
}

/**
 * Fields present on the canonical source record that this mapping version
 * does not (yet) have a named Ed-Fi target for. Preserved verbatim, never
 * dropped (Interoperability Plan: "unknown/unmapped fields are preserved in
 * a passthrough envelope and surfaced in the mapping report, never dropped
 * silently").
 */
export interface EdFiPassthroughEnvelope {
  /** Canonical source entity these fields were read from. */
  sourceEntity: string;
  /** Canonical source record id. */
  sourceId: string;
  /** field name -> original value, exactly as read from the canonical source. */
  fields: Record<string, unknown>;
}

export interface EdFiSedmDocument<TBody> {
  meta: EdFiSedmDocumentMeta;
  /** Ed-Fi resource body (the mapped fields this version DOES understand). */
  body: TBody;
  /** Present only when the source record carried fields this version left unmapped. */
  passthrough?: EdFiPassthroughEnvelope;
}

/* ---------------------------------------------------------------------- */
/* Mapping-report finding kinds.                                           */
/* ---------------------------------------------------------------------- */

export type EdFiMappingFindingKind =
  | "unmapped_field_preserved"
  | "surface_unavailable_source"
  | "readback_divergence"
  | "source_read_error"
  | "no_active_version";

export interface EdFiMappingFinding {
  kind: EdFiMappingFindingKind;
  surface: EdFiSedmSurface;
  sourceEntity?: string;
  sourceId?: string;
  /** Machine-readable field path for unmapped_field_preserved findings. */
  field?: string;
  detail: string;
}

/** Accumulated across one export run — never silently dropped, always surfaced. */
export interface EdFiMappingReport {
  adapterIdentity: typeof ADAPTER_IDENTITY;
  mappingVersion: typeof MAPPING_VERSION;
  findings: EdFiMappingFinding[];
}

/* ---------------------------------------------------------------------- */
/* Output document bodies (best-effort reconstruction — see module doc).   */
/* ---------------------------------------------------------------------- */

export type EdFiDisabilityDeterminationSource = "medical" | "school_evaluation" | "outside_evaluation";

export interface EdFiDisability {
  disabilityDescriptor: string;
  disabilityDeterminationSourceType?: EdFiDisabilityDeterminationSource;
  orderOfDisability?: number;
}

/** studentSpecialEducationProgramAssociations body (established resource). */
export interface StudentSpecialEducationProgramAssociationBody {
  studentReference: EdFiStudentReference;
  educationOrganizationReference: EdFiEducationOrganizationReference;
  programReference: { programName: string; programTypeDescriptor: string };
  beginDate: string;
  endDate?: string;
  iepBeginDate?: string;
  iepEndDate?: string;
  iepReviewDate?: string;
  ideaEligibility: boolean;
  disabilities: EdFiDisability[];
}

/** studentIndividualEducationPlans body (SEDM 6.1 early access — candidate shape). */
export interface StudentIndividualEducationPlanBody {
  studentReference: EdFiStudentReference;
  educationOrganizationReference: EdFiEducationOrganizationReference;
  /** Canonical plan id — kept alongside the natural key for traceability. */
  planIdentifier: string;
  /** The active version's number, when the plan has an activated version. */
  activeVersionNumber?: number;
  lifecycleStatusDescriptor: string;
  effectiveBeginDate?: string;
  effectiveEndDate?: string;
  annualReviewDueDate?: string;
  reevaluationDueDate?: string;
}

/** studentIndividualEducationPlanGoals body (SEDM 6.1 early access — candidate shape). */
export interface StudentIndividualEducationPlanGoalBody {
  studentReference: EdFiStudentReference;
  /** Canonical plan id this goal's version belongs to. */
  planIdentifier: string;
  goalIdentifier: string;
  goalDescription: string;
  domainDescriptor: string;
  baselineStatement: string;
  targetStatement: string;
  objectivesRequired: boolean;
}

/** studentSpecialEducationServicePrescriptions body (SEDM 6.1 early access — candidate shape). */
export interface StudentSpecialEducationServicePrescriptionBody {
  studentReference: EdFiStudentReference;
  planIdentifier: string;
  serviceDescription: string;
  serviceCategoryDescriptor: "special_education" | "related_service" | "supplementary";
  providerRoleDescriptor: string;
  frequencyCount: number;
  frequencyPeriodDescriptor: "daily" | "weekly" | "biweekly" | "monthly";
  sessionMinutes: number;
  beginDate: string;
  endDate: string;
}

/** studentSpecialEducationServiceDeliveries body (SEDM 6.1 early access — candidate shape). */
export interface StudentSpecialEducationServiceDeliveryBody {
  studentReference: EdFiStudentReference;
  servicePrescriptionIdentifier: string;
  scheduledDate: string;
  outcomeDescriptor: string;
  deliveredMinutes: number;
  learnerAttendedIndicator: boolean;
  providerAttendedIndicator: boolean;
  makeupRequiredIndicator: boolean;
}

/** studentIDEAEvents body (SEDM 6.1 early access — candidate shape). */
export interface StudentIdeaEventBody {
  studentReference: EdFiStudentReference;
  ideaEventTypeDescriptor: string;
  eventDate: string;
  note?: string;
}

export type EdFiSedmAnyDocument =
  | EdFiSedmDocument<StudentSpecialEducationProgramAssociationBody>
  | EdFiSedmDocument<StudentIndividualEducationPlanBody>
  | EdFiSedmDocument<StudentIndividualEducationPlanGoalBody>
  | EdFiSedmDocument<StudentSpecialEducationServicePrescriptionBody>
  | EdFiSedmDocument<StudentSpecialEducationServiceDeliveryBody>
  | EdFiSedmDocument<StudentIdeaEventBody>;

/* ---------------------------------------------------------------------- */
/* Canonical source shapes this adapter reads (re-exported for callers).   */
/* ---------------------------------------------------------------------- */

export type { IdeaEvent, IepGoal, IepPlan, IepServiceDelivery, IepServicePrescription, IepVersion };
