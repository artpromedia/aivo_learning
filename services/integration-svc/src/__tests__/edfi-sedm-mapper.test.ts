/**
 * Ed-Fi SEDM 6.1 mapper contract tests — golden canonical inputs built from
 * `@aivo/iep-contracts`'s frozen fixtures (the SAME fixtures iep-svc's own
 * domain tests pin against) → expected Ed-Fi documents. Covers:
 *   - golden mapping (plan/version → association + plan documents; goal →
 *     goal document; service prescription → service-prescription document;
 *     IDEA event → IDEA-event document; service delivery → service-delivery
 *     document);
 *   - unknown-field preservation (every canonical field this mapping
 *     version doesn't understand survives verbatim in the passthrough
 *     envelope, and a matching finding is raised — never a silent drop);
 *   - version pin (every document's meta carries the pinned adapter
 *     identity / data-standard version / mapping version, and the early-
 *     access `unverified_upstream_shape` marker).
 *
 * `@aivo/iep-contracts/fixtures` has no packaged `IdeaEvent` fixture (that
 * package is read-only from this service) — `ideaEventFixture` below is a
 * local, deterministic golden input built to the same `IdeaEvent` contract
 * shape, reusing `planFixture`'s scope chain for coherence.
 */
import { describe, expect, it } from "vitest";
import type { IdeaEvent } from "@aivo/iep-contracts";
import {
  activeVersionFixture,
  cancelledSessionFixture,
  deliveredSessionFixture,
  planFixture,
  readingGoalFixture,
  readingServicePrescriptionFixture,
} from "@aivo/iep-contracts/fixtures";
import {
  mapStudentIdeaEvent,
  mapStudentIndividualEducationPlan,
  mapStudentIndividualEducationPlanGoal,
  mapStudentSpecialEducationProgramAssociation,
  mapStudentSpecialEducationServiceDelivery,
  mapStudentSpecialEducationServicePrescription,
} from "../connectors/edfi_sedm/mapper.js";
import { ADAPTER_IDENTITY, EDFI_DATA_STANDARD_VERSION, MAPPING_VERSION } from "../connectors/edfi_sedm/types.js";

const ideaEventFixture: IdeaEvent = {
  id: "00000000-0000-4000-8000-00000000005a",
  tenantId: planFixture.tenantId,
  districtId: planFixture.districtId,
  schoolId: planFixture.schoolId,
  learnerId: planFixture.learnerId,
  planId: planFixture.id,
  eventType: "referral",
  occurredAt: "2025-09-02T13:00:00Z",
  startsDeadline: { timelineRuleId: "idea.initial_evaluation.60_school_days", dueDate: "2025-11-28" },
  note: "Parent-initiated referral meeting with the case manager.",
  compliancePackVersionId: planFixture.compliancePackVersionId,
  createdAt: "2025-09-02T13:05:00Z",
  createdBy: "00000000-0000-4000-8000-000000000030",
  source: "human_entry",
  dataClassification: "iep_legal_record",
  retentionClass: "legal_record_retention",
};

// Fixtures are typed TS objects; a real HTTP round-trip through iep-svc is a
// plain JSON object with the same shape — round-tripping through
// JSON here pins the mapper against exactly what the wire actually carries
// (Dates would not survive this; the fixtures are already ISO strings).
const rawPlan = JSON.parse(JSON.stringify(planFixture)) as Record<string, unknown>;
const rawGoal = JSON.parse(JSON.stringify(readingGoalFixture)) as Record<string, unknown>;
const rawRx = JSON.parse(JSON.stringify(readingServicePrescriptionFixture)) as Record<string, unknown>;
const rawIdeaEvent = JSON.parse(JSON.stringify(ideaEventFixture)) as Record<string, unknown>;
const rawDelivery = JSON.parse(JSON.stringify(deliveredSessionFixture)) as Record<string, unknown>;
const rawCancelledDelivery = JSON.parse(JSON.stringify(cancelledSessionFixture)) as Record<string, unknown>;

describe("mapStudentSpecialEducationProgramAssociation (golden fixture)", () => {
  const { document, findings } = mapStudentSpecialEducationProgramAssociation(rawPlan);

  it("maps the established Ed-Fi resource fields exactly", () => {
    expect(document.body).toEqual({
      studentReference: { studentUniqueId: planFixture.learnerId },
      educationOrganizationReference: { educationOrganizationId: planFixture.schoolId },
      programReference: { programName: "Special Education", programTypeDescriptor: "Special Education" },
      beginDate: "2025-10-01",
      endDate: undefined,
      iepBeginDate: "2025-10-01",
      iepEndDate: undefined,
      iepReviewDate: "2026-09-30",
      ideaEligibility: true,
      disabilities: [{ disabilityDescriptor: "Specific Learning Disability", orderOfDisability: 1 }],
    });
  });

  it("preserves every unmapped plan field verbatim in the passthrough envelope", () => {
    expect(document.passthrough?.sourceEntity).toBe("iep_plan");
    expect(document.passthrough?.sourceId).toBe(planFixture.id);
    const fields = document.passthrough?.fields ?? {};
    // Every key NOT consumed by the mapped body must survive, unchanged.
    expect(fields.tenantId).toBe(planFixture.tenantId);
    expect(fields.districtId).toBe(planFixture.districtId);
    expect(fields.activeVersionId).toBe(planFixture.activeVersionId);
    expect(fields.reevaluationDue).toBe(planFixture.reevaluationDue);
    expect(fields.eligibilityDecision).toEqual(planFixture.eligibilityDecision);
    expect(fields.compliancePackVersionId).toBe(planFixture.compliancePackVersionId);
    expect(fields.createdAt).toBe(planFixture.createdAt);
    expect(fields.createdBy).toBe(planFixture.createdBy);
    expect(fields.source).toBe(planFixture.source);
    expect(fields.dataClassification).toBe(planFixture.dataClassification);
    expect(fields.retentionClass).toBe(planFixture.retentionClass);
    // Nothing consumed by the mapped body leaks into passthrough.
    expect(fields.id).toBeUndefined();
    expect(fields.learnerId).toBeUndefined();
    expect(fields.schoolId).toBeUndefined();
    expect(fields.lifecycleState).toBeUndefined();
    expect(fields.effectivePeriod).toBeUndefined();
    expect(fields.annualReviewDue).toBeUndefined();
  });

  it("raises one unmapped_field_preserved finding per preserved field — never silent", () => {
    expect(findings.length).toBe(Object.keys(document.passthrough?.fields ?? {}).length);
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) {
      expect(f.kind).toBe("unmapped_field_preserved");
      expect(f.sourceEntity).toBe("iep_plan");
      expect(f.sourceId).toBe(planFixture.id);
    }
    expect(findings.some((f) => f.field === "eligibilityDecision")).toBe(true);
  });

  it("pins adapter identity, data-standard version, mapping version, and the early-access marker", () => {
    expect(document.meta.adapterIdentity).toBe(ADAPTER_IDENTITY);
    expect(document.meta.adapterIdentity).toBe("edfi-sedm/6.1/adapter@1.0.0");
    expect(document.meta.dataStandardVersion).toBe(EDFI_DATA_STANDARD_VERSION);
    expect(document.meta.dataStandardVersion).toBe("6.1");
    expect(document.meta.mappingVersion).toBe(MAPPING_VERSION);
    expect(document.meta.unverified_upstream_shape).toBe(true);
    expect(document.meta.resourceName).toBe("studentSpecialEducationProgramAssociations");
    expect(document.meta.surface).toBe("STUDENT_IEP");
  });
});

describe("mapStudentIndividualEducationPlan (golden fixture, SEDM 6.1 early-access candidate)", () => {
  const { document } = mapStudentIndividualEducationPlan(rawPlan, activeVersionFixture.versionNumber);

  it("maps the plan-head fields, including the active version number handed in by the caller", () => {
    expect(document.body).toEqual({
      studentReference: { studentUniqueId: planFixture.learnerId },
      educationOrganizationReference: { educationOrganizationId: planFixture.schoolId },
      planIdentifier: planFixture.id,
      activeVersionNumber: 12,
      lifecycleStatusDescriptor: "amendment_proposed",
      effectiveBeginDate: "2025-10-01",
      effectiveEndDate: undefined,
      annualReviewDueDate: "2026-09-30",
      reevaluationDueDate: "2028-09-30",
    });
  });

  it("is honestly marked as an unverified early-access candidate resource", () => {
    expect(document.meta.resourceName).toBe("studentIndividualEducationPlans");
    expect(document.meta.unverified_upstream_shape).toBe(true);
    expect(document.meta.verification.resourceExistenceConfirmed).toBe(false);
    expect(document.meta.verification.fieldShapeConfirmedOffline).toBe(false);
    expect(document.meta.verification.note).toMatch(/EARLY ACCESS/);
  });
});

describe("mapStudentIndividualEducationPlanGoal (golden fixture)", () => {
  const { document, findings } = mapStudentIndividualEducationPlanGoal(rawGoal);

  it("maps the goal fields", () => {
    expect(document.body).toEqual({
      studentReference: { studentUniqueId: readingGoalFixture.learnerId },
      planIdentifier: readingGoalFixture.planId,
      goalIdentifier: readingGoalFixture.id,
      goalDescription: readingGoalFixture.statement,
      domainDescriptor: "reading_comprehension",
      baselineStatement: readingGoalFixture.baselineStatement,
      targetStatement: readingGoalFixture.targetStatement,
      objectivesRequired: false,
    });
  });

  it("preserves skillRefs/standardRefs (no Ed-Fi target defined yet) in the passthrough envelope", () => {
    expect(document.passthrough?.fields.skillRefs).toEqual(readingGoalFixture.skillRefs);
    expect(document.passthrough?.fields.standardRefs).toEqual(readingGoalFixture.standardRefs);
    expect(document.passthrough?.fields.measurementPlanId).toBe(readingGoalFixture.measurementPlanId);
    expect(findings.some((f) => f.field === "skillRefs")).toBe(true);
  });

  it("is scoped to the STUDENT_IEP_GOALS surface", () => {
    expect(document.meta.surface).toBe("STUDENT_IEP_GOALS");
    expect(document.meta.resourceName).toBe("studentIndividualEducationPlanGoals");
  });
});

describe("mapStudentSpecialEducationServicePrescription (golden fixture)", () => {
  const { document, findings } = mapStudentSpecialEducationServicePrescription(rawRx);

  it("maps the service-prescription fields, including the closed vocabularies verbatim", () => {
    expect(document.body).toEqual({
      studentReference: { studentUniqueId: readingServicePrescriptionFixture.learnerId },
      planIdentifier: readingServicePrescriptionFixture.planId,
      serviceDescription: "specialized reading instruction",
      serviceCategoryDescriptor: "special_education",
      providerRoleDescriptor: "reading_specialist",
      frequencyCount: 5,
      frequencyPeriodDescriptor: "weekly",
      sessionMinutes: 45,
      beginDate: "2025-10-01",
      endDate: "2026-09-30",
    });
  });

  it("preserves goalIds/location/groupSize (no Ed-Fi target defined yet) in the passthrough envelope", () => {
    const fields = document.passthrough?.fields ?? {};
    expect(fields.goalIds).toEqual(readingServicePrescriptionFixture.goalIds);
    expect(fields.location).toBe(readingServicePrescriptionFixture.location);
    expect(fields.groupSize).toBe(readingServicePrescriptionFixture.groupSize);
    expect(findings.some((f) => f.field === "goalIds")).toBe(true);
  });

  it("is scoped to the SERVICE_PRESCRIPTIONS surface", () => {
    expect(document.meta.surface).toBe("SERVICE_PRESCRIPTIONS");
    expect(document.meta.resourceName).toBe("studentSpecialEducationServicePrescriptions");
  });
});

describe("mapStudentSpecialEducationServiceDelivery (golden fixture)", () => {
  const { document, findings } = mapStudentSpecialEducationServiceDelivery(rawDelivery);

  it("maps a delivered session's fields", () => {
    expect(document.body).toEqual({
      studentReference: { studentUniqueId: deliveredSessionFixture.learnerId },
      servicePrescriptionIdentifier: deliveredSessionFixture.servicePrescriptionId,
      scheduledDate: deliveredSessionFixture.scheduledFor,
      outcomeDescriptor: "delivered",
      deliveredMinutes: 45,
      learnerAttendedIndicator: true,
      providerAttendedIndicator: true,
      makeupRequiredIndicator: false,
    });
  });

  it("maps a provider-cancelled session, including the server-enforced make-up obligation", () => {
    const cancelled = mapStudentSpecialEducationServiceDelivery(rawCancelledDelivery);
    expect(cancelled.document.body).toEqual({
      studentReference: { studentUniqueId: cancelledSessionFixture.learnerId },
      servicePrescriptionIdentifier: cancelledSessionFixture.servicePrescriptionId,
      scheduledDate: cancelledSessionFixture.scheduledFor,
      outcomeDescriptor: "missed_provider_cancelled",
      deliveredMinutes: 0,
      learnerAttendedIndicator: false,
      providerAttendedIndicator: false,
      makeupRequiredIndicator: true,
    });
  });

  it("preserves planId/versionId/providerId/goalIds/sourceEventId (no Ed-Fi target defined yet) in the passthrough envelope", () => {
    const fields = document.passthrough?.fields ?? {};
    expect(fields.planId).toBe(deliveredSessionFixture.planId);
    expect(fields.versionId).toBe(deliveredSessionFixture.versionId);
    expect(fields.providerId).toBe(deliveredSessionFixture.providerId);
    expect(fields.goalIds).toEqual(deliveredSessionFixture.goalIds);
    expect(fields.sourceEventId).toBe(deliveredSessionFixture.sourceEventId);
    expect(fields.note).toBe(deliveredSessionFixture.note);
    // Nothing consumed by the mapped body leaks into passthrough.
    expect(fields.id).toBeUndefined();
    expect(fields.learnerId).toBeUndefined();
    expect(fields.servicePrescriptionId).toBeUndefined();
    expect(fields.scheduledFor).toBeUndefined();
    expect(fields.outcome).toBeUndefined();
    expect(fields.deliveredMinutes).toBeUndefined();
    expect(fields.learnerAttended).toBeUndefined();
    expect(fields.providerAttended).toBeUndefined();
    expect(fields.makeupRequired).toBeUndefined();
    expect(findings.some((f) => f.field === "sourceEventId")).toBe(true);
  });

  it("raises one unmapped_field_preserved finding per preserved field, all scoped to SERVICE_DELIVERY", () => {
    expect(findings.length).toBe(Object.keys(document.passthrough?.fields ?? {}).length);
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) {
      expect(f.kind).toBe("unmapped_field_preserved");
      expect(f.surface).toBe("SERVICE_DELIVERY");
      expect(f.sourceEntity).toBe("iep_service_delivery");
      expect(f.sourceId).toBe(deliveredSessionFixture.id);
    }
  });

  it("is scoped to the SERVICE_DELIVERY surface as an unverified early-access candidate", () => {
    expect(document.meta.surface).toBe("SERVICE_DELIVERY");
    expect(document.meta.resourceName).toBe("studentSpecialEducationServiceDeliveries");
    expect(document.meta.unverified_upstream_shape).toBe(true);
    expect(document.meta.verification.resourceExistenceConfirmed).toBe(false);
  });
});

describe("mapStudentIdeaEvent (golden fixture)", () => {
  const { document, findings } = mapStudentIdeaEvent(rawIdeaEvent);

  it("maps the IDEA-event fields", () => {
    expect(document.body).toEqual({
      studentReference: { studentUniqueId: ideaEventFixture.learnerId },
      ideaEventTypeDescriptor: "referral",
      eventDate: ideaEventFixture.occurredAt,
      note: ideaEventFixture.note,
    });
  });

  it("preserves planId/startsDeadline/compliancePackVersionId (no Ed-Fi target defined yet) in the passthrough envelope", () => {
    const fields = document.passthrough?.fields ?? {};
    expect(fields.planId).toBe(ideaEventFixture.planId);
    expect(fields.startsDeadline).toEqual(ideaEventFixture.startsDeadline);
    expect(fields.compliancePackVersionId).toBe(ideaEventFixture.compliancePackVersionId);
    expect(fields.tenantId).toBe(ideaEventFixture.tenantId);
    expect(fields.createdAt).toBe(ideaEventFixture.createdAt);
    expect(fields.createdBy).toBe(ideaEventFixture.createdBy);
    // Nothing consumed by the mapped body leaks into passthrough.
    expect(fields.id).toBeUndefined();
    expect(fields.learnerId).toBeUndefined();
    expect(fields.eventType).toBeUndefined();
    expect(fields.occurredAt).toBeUndefined();
    expect(fields.note).toBeUndefined();
    expect(findings.some((f) => f.field === "startsDeadline")).toBe(true);
  });

  it("raises one unmapped_field_preserved finding per preserved field, all scoped to IDEA_EVENTS", () => {
    expect(findings.length).toBe(Object.keys(document.passthrough?.fields ?? {}).length);
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) {
      expect(f.kind).toBe("unmapped_field_preserved");
      expect(f.surface).toBe("IDEA_EVENTS");
      expect(f.sourceEntity).toBe("iep_idea_event");
      expect(f.sourceId).toBe(ideaEventFixture.id);
    }
  });

  it("is scoped to the IDEA_EVENTS surface as an unverified early-access candidate", () => {
    expect(document.meta.surface).toBe("IDEA_EVENTS");
    expect(document.meta.resourceName).toBe("studentIDEAEvents");
    expect(document.meta.unverified_upstream_shape).toBe(true);
    expect(document.meta.verification.resourceExistenceConfirmed).toBe(false);
  });
});

describe("version pin — every mapper stamps the SAME pinned identity", () => {
  it("adapter identity / data-standard version / mapping version never drift across surfaces", () => {
    const docs = [
      mapStudentSpecialEducationProgramAssociation(rawPlan).document,
      mapStudentIndividualEducationPlan(rawPlan).document,
      mapStudentIndividualEducationPlanGoal(rawGoal).document,
      mapStudentSpecialEducationServicePrescription(rawRx).document,
      mapStudentSpecialEducationServiceDelivery(rawDelivery).document,
      mapStudentIdeaEvent(rawIdeaEvent).document,
    ];
    for (const doc of docs) {
      expect(doc.meta.adapterIdentity).toBe("edfi-sedm/6.1/adapter@1.0.0");
      expect(doc.meta.dataStandardVersion).toBe("6.1");
      expect(doc.meta.mappingVersion).toBe("1.0.0");
      expect(doc.meta.unverified_upstream_shape).toBe(true);
    }
  });
});
