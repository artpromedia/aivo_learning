/**
 * Ed-Fi SEDM 6.1 EXPORT mapping — canonical iep-svc JSON → Ed-Fi documents.
 *
 * Pure functions: every mapper takes the RAW JSON object iep-svc's HTTP API
 * actually returned (not a narrowly-typed re-shaping of it) so a field the
 * frozen `@aivo/iep-contracts` shapes don't (yet) declare — or a DB column
 * iep-svc added after this adapter shipped — still survives into the
 * passthrough envelope instead of silently vanishing. Each mapper declares
 * exactly which top-level keys it CONSUMES for the mapped Ed-Fi body;
 * everything else on the raw object becomes that record's
 * `EdFiPassthroughEnvelope` and a matching `unmapped_field_preserved`
 * finding on the mapping report.
 *
 * See `types.ts`'s module doc for what could/could not be verified offline
 * about the actual upstream Ed-Fi SEDM 6.1 shapes — every document this file
 * produces carries `unverified_upstream_shape: true`.
 */
import {
  ADAPTER_IDENTITY,
  EDFI_DATA_STANDARD_VERSION,
  EDFI_SEDM_IEP_PLAN_RESOURCE_NAME,
  EDFI_SEDM_RESOURCE_NAMES,
  MAPPING_VERSION,
  type EdFiMappingFinding,
  type EdFiPassthroughEnvelope,
  type EdFiSedmDocument,
  type EdFiSedmDocumentMeta,
  type EdFiSedmSurface,
  type StudentIdeaEventBody,
  type StudentIndividualEducationPlanBody,
  type StudentIndividualEducationPlanGoalBody,
  type StudentSpecialEducationProgramAssociationBody,
  type StudentSpecialEducationServiceDeliveryBody,
  type StudentSpecialEducationServicePrescriptionBody,
} from "./types.js";

type RawRecord = Record<string, unknown>;

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
function bool(v: unknown): boolean {
  return v === true;
}
function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

const VERIFICATION_ESTABLISHED = {
  resourceExistenceConfirmed: true,
  fieldShapeConfirmedOffline: false,
  note:
    "studentSpecialEducationProgramAssociations is a long-established Ed-Fi Special Education " +
    "domain resource (stable since Data Standard 2.1); its existence and general shape are " +
    "corroborated by Ed-Fi's public documentation, but the exact field-by-field JSON Schema for " +
    "Data Standard 6.1 specifically was not obtainable offline at adapter-authoring time.",
};

const VERIFICATION_EARLY_ACCESS_CANDIDATE = {
  resourceExistenceConfirmed: false,
  fieldShapeConfirmedOffline: false,
  note:
    "This is one of the five NEW Special Education Data Model entities Ed-Fi shipped as an EARLY " +
    "ACCESS domain in Data Standard 6.1 (\"expected to evolve based on community feedback and " +
    "should not be considered final\" — Ed-Fi Alliance). The resource/property name here is a " +
    "CANDIDATE built from Ed-Fi's documented naming convention, not copied from a verified " +
    "published schema — treat it as a documented, versioned mapping guess pending a real Ed-Fi " +
    "environment contract test (see docs/iep-platform/IMPLEMENTATION_REPORT.md §13.3).",
};

function buildMeta(surface: EdFiSedmSurface, resourceName: string, established: boolean): EdFiSedmDocumentMeta {
  return {
    adapterIdentity: ADAPTER_IDENTITY,
    dataStandardVersion: EDFI_DATA_STANDARD_VERSION,
    mappingVersion: MAPPING_VERSION,
    surface,
    resourceName,
    unverified_upstream_shape: true,
    verification: established ? VERIFICATION_ESTABLISHED : VERIFICATION_EARLY_ACCESS_CANDIDATE,
  };
}

function buildPassthrough(
  sourceEntity: string,
  sourceId: string,
  raw: RawRecord,
  consumedKeys: ReadonlySet<string>,
): { passthrough?: EdFiPassthroughEnvelope; findings: EdFiMappingFinding[] } {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (consumedKeys.has(key)) continue;
    if (value === undefined) continue;
    fields[key] = value;
  }
  if (Object.keys(fields).length === 0) return { findings: [] };
  return {
    passthrough: { sourceEntity, sourceId, fields },
    findings: Object.keys(fields).map((field) => ({
      kind: "unmapped_field_preserved" as const,
      surface: sourceEntityToSurface(sourceEntity),
      sourceEntity,
      sourceId,
      field,
      detail: `"${field}" on ${sourceEntity} ${sourceId} has no mapped Ed-Fi SEDM 6.1 target in mapping ${MAPPING_VERSION} — preserved verbatim in the passthrough envelope, never dropped.`,
    })),
  };
}

function sourceEntityToSurface(sourceEntity: string): EdFiSedmSurface {
  if (sourceEntity === "iep_goal") return "STUDENT_IEP_GOALS";
  if (sourceEntity === "iep_service_prescription") return "SERVICE_PRESCRIPTIONS";
  if (sourceEntity === "iep_idea_event") return "IDEA_EVENTS";
  if (sourceEntity === "iep_service_delivery") return "SERVICE_DELIVERY";
  return "STUDENT_IEP";
}

/* ---------------------------------------------------------------------- */
/* studentSpecialEducationProgramAssociations                              */
/* ---------------------------------------------------------------------- */

const PLAN_ASSOCIATION_CONSUMED = new Set([
  "id",
  "learnerId",
  "schoolId",
  "lifecycleState",
  "effectivePeriod",
  "annualReviewDue",
]);

export function mapStudentSpecialEducationProgramAssociation(rawPlan: RawRecord): {
  document: EdFiSedmDocument<StudentSpecialEducationProgramAssociationBody>;
  findings: EdFiMappingFinding[];
} {
  const id = str(rawPlan.id) ?? "";
  const learnerId = str(rawPlan.learnerId) ?? "";
  const schoolId = str(rawPlan.schoolId) ?? "";
  const effectivePeriod = (rawPlan.effectivePeriod ?? {}) as { start?: string; end?: string };
  const eligibilityDecision = rawPlan.eligibilityDecision as
    | { primaryCategory?: string; secondaryCategory?: string }
    | undefined;

  const disabilities: StudentSpecialEducationProgramAssociationBody["disabilities"] = [];
  if (eligibilityDecision?.primaryCategory) {
    disabilities.push({ disabilityDescriptor: eligibilityDecision.primaryCategory, orderOfDisability: 1 });
  }
  if (eligibilityDecision?.secondaryCategory) {
    disabilities.push({ disabilityDescriptor: eligibilityDecision.secondaryCategory, orderOfDisability: 2 });
  }

  const body: StudentSpecialEducationProgramAssociationBody = {
    studentReference: { studentUniqueId: learnerId },
    educationOrganizationReference: { educationOrganizationId: schoolId },
    programReference: { programName: "Special Education", programTypeDescriptor: "Special Education" },
    beginDate: effectivePeriod.start ?? "",
    endDate: effectivePeriod.end,
    iepBeginDate: effectivePeriod.start,
    iepEndDate: effectivePeriod.end,
    iepReviewDate: str(rawPlan.annualReviewDue),
    ideaEligibility: !!eligibilityDecision?.primaryCategory,
    disabilities,
  };

  const { passthrough, findings } = buildPassthrough(
    "iep_plan",
    id,
    rawPlan,
    PLAN_ASSOCIATION_CONSUMED,
  );

  return {
    document: {
      meta: buildMeta("STUDENT_IEP", EDFI_SEDM_RESOURCE_NAMES.STUDENT_IEP, /* established */ true),
      body,
      passthrough,
    },
    findings,
  };
}

/* ---------------------------------------------------------------------- */
/* studentIndividualEducationPlans (SEDM 6.1 early access candidate)       */
/* ---------------------------------------------------------------------- */

const PLAN_DOCUMENT_CONSUMED = new Set([
  "id",
  "learnerId",
  "schoolId",
  "lifecycleState",
  "effectivePeriod",
  "annualReviewDue",
  "reevaluationDue",
]);

export function mapStudentIndividualEducationPlan(
  rawPlan: RawRecord,
  activeVersionNumber?: number,
): { document: EdFiSedmDocument<StudentIndividualEducationPlanBody>; findings: EdFiMappingFinding[] } {
  const id = str(rawPlan.id) ?? "";
  const learnerId = str(rawPlan.learnerId) ?? "";
  const schoolId = str(rawPlan.schoolId) ?? "";
  const effectivePeriod = (rawPlan.effectivePeriod ?? {}) as { start?: string; end?: string };

  const body: StudentIndividualEducationPlanBody = {
    studentReference: { studentUniqueId: learnerId },
    educationOrganizationReference: { educationOrganizationId: schoolId },
    planIdentifier: id,
    activeVersionNumber,
    lifecycleStatusDescriptor: str(rawPlan.lifecycleState) ?? "unknown",
    effectiveBeginDate: effectivePeriod.start,
    effectiveEndDate: effectivePeriod.end,
    annualReviewDueDate: str(rawPlan.annualReviewDue),
    reevaluationDueDate: str(rawPlan.reevaluationDue),
  };

  const { passthrough, findings } = buildPassthrough("iep_plan", id, rawPlan, PLAN_DOCUMENT_CONSUMED);

  return {
    document: {
      meta: buildMeta("STUDENT_IEP", EDFI_SEDM_IEP_PLAN_RESOURCE_NAME, /* established */ false),
      body,
      passthrough,
    },
    findings,
  };
}

/* ---------------------------------------------------------------------- */
/* studentIndividualEducationPlanGoals (SEDM 6.1 early access candidate)   */
/* ---------------------------------------------------------------------- */

const GOAL_CONSUMED = new Set([
  "id",
  "planId",
  "statement",
  "domain",
  "baselineStatement",
  "targetStatement",
  "objectivesRequired",
]);

export function mapStudentIndividualEducationPlanGoal(rawGoal: RawRecord): {
  document: EdFiSedmDocument<StudentIndividualEducationPlanGoalBody>;
  findings: EdFiMappingFinding[];
} {
  const id = str(rawGoal.id) ?? "";
  const learnerId = str(rawGoal.learnerId) ?? "";
  const planId = str(rawGoal.planId) ?? "";

  const body: StudentIndividualEducationPlanGoalBody = {
    studentReference: { studentUniqueId: learnerId },
    planIdentifier: planId,
    goalIdentifier: id,
    goalDescription: str(rawGoal.statement) ?? "",
    domainDescriptor: str(rawGoal.domain) ?? "",
    baselineStatement: str(rawGoal.baselineStatement) ?? "",
    targetStatement: str(rawGoal.targetStatement) ?? "",
    objectivesRequired: bool(rawGoal.objectivesRequired),
  };

  const { passthrough, findings } = buildPassthrough("iep_goal", id, rawGoal, GOAL_CONSUMED);

  return {
    document: {
      meta: buildMeta(
        "STUDENT_IEP_GOALS",
        EDFI_SEDM_RESOURCE_NAMES.STUDENT_IEP_GOALS,
        /* established */ false,
      ),
      body,
      passthrough,
    },
    findings,
  };
}

/* ---------------------------------------------------------------------- */
/* studentSpecialEducationServicePrescriptions (SEDM 6.1 early access)     */
/* ---------------------------------------------------------------------- */

const SERVICE_PRESCRIPTION_CONSUMED = new Set([
  "id",
  "planId",
  "serviceType",
  "category",
  "providerRole",
  "frequency",
  "sessionMinutes",
  "startDate",
  "endDate",
]);

const VALID_SERVICE_CATEGORIES = new Set(["special_education", "related_service", "supplementary"]);
const VALID_FREQUENCY_PERIODS = new Set(["daily", "weekly", "biweekly", "monthly"]);

export function mapStudentSpecialEducationServicePrescription(rawRx: RawRecord): {
  document: EdFiSedmDocument<StudentSpecialEducationServicePrescriptionBody>;
  findings: EdFiMappingFinding[];
} {
  const id = str(rawRx.id) ?? "";
  const learnerId = str(rawRx.learnerId) ?? "";
  const planId = str(rawRx.planId) ?? "";
  const frequency = (rawRx.frequency ?? {}) as { count?: number; period?: string };
  const category = str(rawRx.category);
  const period = frequency.period;

  const body: StudentSpecialEducationServicePrescriptionBody = {
    studentReference: { studentUniqueId: learnerId },
    planIdentifier: planId,
    serviceDescription: str(rawRx.serviceType) ?? "",
    serviceCategoryDescriptor: (VALID_SERVICE_CATEGORIES.has(category ?? "")
      ? category
      : "supplementary") as StudentSpecialEducationServicePrescriptionBody["serviceCategoryDescriptor"],
    providerRoleDescriptor: str(rawRx.providerRole) ?? "",
    frequencyCount: num(frequency.count) ?? 0,
    frequencyPeriodDescriptor: (VALID_FREQUENCY_PERIODS.has(period ?? "")
      ? period
      : "weekly") as StudentSpecialEducationServicePrescriptionBody["frequencyPeriodDescriptor"],
    sessionMinutes: num(rawRx.sessionMinutes) ?? 0,
    beginDate: str(rawRx.startDate) ?? "",
    endDate: str(rawRx.endDate) ?? "",
  };

  const { passthrough, findings } = buildPassthrough(
    "iep_service_prescription",
    id,
    rawRx,
    SERVICE_PRESCRIPTION_CONSUMED,
  );

  return {
    document: {
      meta: buildMeta(
        "SERVICE_PRESCRIPTIONS",
        EDFI_SEDM_RESOURCE_NAMES.SERVICE_PRESCRIPTIONS,
        /* established */ false,
      ),
      body,
      passthrough,
    },
    findings,
  };
}

/* ---------------------------------------------------------------------- */
/* studentSpecialEducationServiceDeliveries (SEDM 6.1 early access)        */
/* ---------------------------------------------------------------------- */

const SERVICE_DELIVERY_CONSUMED = new Set([
  "id",
  "learnerId",
  "servicePrescriptionId",
  "scheduledFor",
  "outcome",
  "deliveredMinutes",
  "learnerAttended",
  "providerAttended",
  "makeupRequired",
]);

/**
 * `iep-svc`'s `GET /api/iep/learners/:learnerId/service-deliveries`
 * (`listIepLearnerServiceDeliveries`) — see `source-client.ts` module doc.
 * `outcomeDescriptor` carries the canonical `ServiceSessionOutcome` value
 * verbatim (e.g. `delivered`, `missed_provider_cancelled`) — Ed-Fi's exact
 * descriptor vocabulary for this SEDM 6.1 candidate resource was not
 * resolvable offline (see module doc), so the source value is passed
 * through rather than guessed at a mapping table that might not exist.
 */
export function mapStudentSpecialEducationServiceDelivery(rawDelivery: RawRecord): {
  document: EdFiSedmDocument<StudentSpecialEducationServiceDeliveryBody>;
  findings: EdFiMappingFinding[];
} {
  const id = str(rawDelivery.id) ?? "";
  const learnerId = str(rawDelivery.learnerId) ?? "";

  const body: StudentSpecialEducationServiceDeliveryBody = {
    studentReference: { studentUniqueId: learnerId },
    servicePrescriptionIdentifier: str(rawDelivery.servicePrescriptionId) ?? "",
    scheduledDate: str(rawDelivery.scheduledFor) ?? "",
    outcomeDescriptor: str(rawDelivery.outcome) ?? "",
    deliveredMinutes: num(rawDelivery.deliveredMinutes) ?? 0,
    learnerAttendedIndicator: bool(rawDelivery.learnerAttended),
    providerAttendedIndicator: bool(rawDelivery.providerAttended),
    makeupRequiredIndicator: bool(rawDelivery.makeupRequired),
  };

  const { passthrough, findings } = buildPassthrough(
    "iep_service_delivery",
    id,
    rawDelivery,
    SERVICE_DELIVERY_CONSUMED,
  );

  return {
    document: {
      meta: buildMeta(
        "SERVICE_DELIVERY",
        EDFI_SEDM_RESOURCE_NAMES.SERVICE_DELIVERY,
        /* established */ false,
      ),
      body,
      passthrough,
    },
    findings,
  };
}

/* ---------------------------------------------------------------------- */
/* studentIDEAEvents (SEDM 6.1 early access candidate)                     */
/* ---------------------------------------------------------------------- */

const IDEA_EVENT_CONSUMED = new Set(["id", "learnerId", "eventType", "occurredAt", "note"]);

/**
 * `iep-svc`'s `GET /api/iep/learners/:learnerId/idea-events`
 * (`listIepLearnerIdeaEvents`) — see `source-client.ts` module doc. Fields
 * this mapping version has no Ed-Fi target for yet (`planId`, the
 * `starts`/`satisfies` timeline-rule linkage, `compliancePackVersionId`, …)
 * survive verbatim in the passthrough envelope, same as every other surface.
 */
export function mapStudentIdeaEvent(rawEvent: RawRecord): {
  document: EdFiSedmDocument<StudentIdeaEventBody>;
  findings: EdFiMappingFinding[];
} {
  const id = str(rawEvent.id) ?? "";
  const learnerId = str(rawEvent.learnerId) ?? "";

  const body: StudentIdeaEventBody = {
    studentReference: { studentUniqueId: learnerId },
    ideaEventTypeDescriptor: str(rawEvent.eventType) ?? "",
    eventDate: str(rawEvent.occurredAt) ?? "",
    note: str(rawEvent.note),
  };

  const { passthrough, findings } = buildPassthrough("iep_idea_event", id, rawEvent, IDEA_EVENT_CONSUMED);

  return {
    document: {
      meta: buildMeta("IDEA_EVENTS", EDFI_SEDM_RESOURCE_NAMES.IDEA_EVENTS, /* established */ false),
      body,
      passthrough,
    },
    findings,
  };
}
