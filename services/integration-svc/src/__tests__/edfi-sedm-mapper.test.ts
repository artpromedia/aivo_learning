/**
 * Ed-Fi SEDM 6.1 mapper contract tests — golden canonical inputs built from
 * `@aivo/iep-contracts`'s frozen fixtures (the SAME fixtures iep-svc's own
 * domain tests pin against) → expected Ed-Fi documents. Covers:
 *   - golden mapping (plan/version → association + plan documents; goal →
 *     goal document; service prescription → service-prescription document);
 *   - unknown-field preservation (every canonical field this mapping
 *     version doesn't understand survives verbatim in the passthrough
 *     envelope, and a matching finding is raised — never a silent drop);
 *   - version pin (every document's meta carries the pinned adapter
 *     identity / data-standard version / mapping version, and the early-
 *     access `unverified_upstream_shape` marker).
 */
import { describe, expect, it } from "vitest";
import {
  activeVersionFixture,
  planFixture,
  readingGoalFixture,
  readingServicePrescriptionFixture,
} from "@aivo/iep-contracts/fixtures";
import {
  mapStudentIndividualEducationPlan,
  mapStudentIndividualEducationPlanGoal,
  mapStudentSpecialEducationProgramAssociation,
  mapStudentSpecialEducationServicePrescription,
} from "../connectors/edfi_sedm/mapper.js";
import { ADAPTER_IDENTITY, EDFI_DATA_STANDARD_VERSION, MAPPING_VERSION } from "../connectors/edfi_sedm/types.js";

// Fixtures are typed TS objects; a real HTTP round-trip through iep-svc is a
// plain JSON object with the same shape — round-tripping through
// JSON here pins the mapper against exactly what the wire actually carries
// (Dates would not survive this; the fixtures are already ISO strings).
const rawPlan = JSON.parse(JSON.stringify(planFixture)) as Record<string, unknown>;
const rawGoal = JSON.parse(JSON.stringify(readingGoalFixture)) as Record<string, unknown>;
const rawRx = JSON.parse(JSON.stringify(readingServicePrescriptionFixture)) as Record<string, unknown>;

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

describe("version pin — every mapper stamps the SAME pinned identity", () => {
  it("adapter identity / data-standard version / mapping version never drift across surfaces", () => {
    const docs = [
      mapStudentSpecialEducationProgramAssociation(rawPlan).document,
      mapStudentIndividualEducationPlan(rawPlan).document,
      mapStudentIndividualEducationPlanGoal(rawGoal).document,
      mapStudentSpecialEducationServicePrescription(rawRx).document,
    ];
    for (const doc of docs) {
      expect(doc.meta.adapterIdentity).toBe("edfi-sedm/6.1/adapter@1.0.0");
      expect(doc.meta.dataStandardVersion).toBe("6.1");
      expect(doc.meta.mappingVersion).toBe("1.0.0");
      expect(doc.meta.unverified_upstream_shape).toBe(true);
    }
  });
});
