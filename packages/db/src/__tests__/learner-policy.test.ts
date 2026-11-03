/**
 * The canonical learner policy engine's package surface and its pure
 * tier decision (no database — learner-policy.db.test.ts covers the loaders
 * and decisions against a migrated Postgres).
 *
 * Surface: @aivo/db exports BOTH the lower-level relationship resolver
 * (`resolveLearnerAccess`, ./learner-access.ts) and the canonical action
 * engine under its collision-free name (`resolveLearnerActionAccess`); the two
 * must stay distinct functions, and the engine's internal id predicate must
 * not leak into the package root.
 */
import { describe, expect, it } from "vitest";
import * as dbRoot from "../index.js";
import {
  CLINICAL_PROFILE_READ,
  INTAKE_ASSESSMENT_READ,
  PROGRESS_READ,
  THERAPY_SUMMARY_READ,
  decideFromGrants,
  legacyCaregiverPermissionKeys,
  type AccessibleLearnerGrant,
} from "../learner-policy/index.js";
import { defaultPermissionsForRelationship } from "@aivo/security";
import { resolveLearnerAccess as lowerLevelResolver } from "../learner-access.js";

const LEARNER = "5f0c7a52-3c1e-4a4e-9d55-6f3f0c2b8a11";

function entry(over: Partial<AccessibleLearnerGrant>): AccessibleLearnerGrant {
  return {
    id: "0b7e0c2e-8d3c-4c55-a7c1-3f7a2f1d9e01",
    learnerId: LEARNER,
    relationship: "caregiver",
    status: "ACCEPTED",
    permissions: [],
    sensitiveCategories: [],
    via: "grant",
    ...over,
  };
}

describe("@aivo/db learner-policy surface", () => {
  it("exports the engine under collision-free names beside the lower-level resolver", () => {
    for (const name of [
      "resolveLearnerActionAccess",
      "resolveTeacherLink",
      "listTeacherLearnerIds",
      "resolveGuardianSeat",
      "resolveEffectivePermissions",
      "listAccessibleLearnerGrants",
      "loadLearnerGrantEntries",
      "listAccessibleLearners",
      "authorizeLearnerRead",
      "authorizeLearnerReadTiers",
      "canReadLearner",
      "listReadableLearnerIds",
      "decideFromGrants",
      "listCareTeamLearnerIds",
      "verifyParentOwnership",
      "runPrincipalScoped",
    ]) {
      expect(typeof (dbRoot as Record<string, unknown>)[name], name).toBe("function");
    }
    // The pre-existing relationship-only resolver keeps its name and identity.
    expect(dbRoot.resolveLearnerAccess).toBe(lowerLevelResolver);
    expect(dbRoot.resolveLearnerAccess).not.toBe(dbRoot.resolveLearnerActionAccess);
    // The engine's id predicate is internal.
    expect("isUuid" in dbRoot).toBe(false);
  });

  it("exports each read policy as one shared object, fresh where the source says so", () => {
    expect(dbRoot.PROGRESS_READ).toBe(PROGRESS_READ);
    expect(THERAPY_SUMMARY_READ).not.toBe(CLINICAL_PROFILE_READ);
    expect(THERAPY_SUMMARY_READ.actions).not.toBe(CLINICAL_PROFILE_READ.actions);
    expect([...THERAPY_SUMMARY_READ.actions]).toEqual([...CLINICAL_PROFILE_READ.actions]);
  });
});

describe("decideFromGrants (tier decision over one learner's grant entries)", () => {
  it("denies with no entries", () => {
    expect(decideFromGrants([], PROGRESS_READ)).toBe(false);
  });

  it("requires the entry to carry a declared action key", () => {
    expect(decideFromGrants([entry({ permissions: ["caregiver.progress.view"] })], PROGRESS_READ)).toBe(true);
    expect(decideFromGrants([entry({ permissions: ["caregiver.schedule.view"] })], PROGRESS_READ)).toBe(false);
  });

  it("fails closed on a PENDING or SUSPENDED candidate", () => {
    expect(decideFromGrants([entry({ status: "PENDING", permissions: ["caregiver.progress.view"] })], PROGRESS_READ)).toBe(
      false,
    );
    expect(
      decideFromGrants([entry({ status: "SUSPENDED", permissions: ["caregiver.progress.view"] })], PROGRESS_READ),
    ).toBe(false);
  });

  it("requires every sensitive category the payload declares", () => {
    const clinicalKey = ["caregiver.support_plan.view"];
    expect(decideFromGrants([entry({ permissions: clinicalKey })], CLINICAL_PROFILE_READ)).toBe(false);
    expect(
      decideFromGrants([entry({ permissions: clinicalKey, sensitiveCategories: ["clinical"] })], CLINICAL_PROFILE_READ),
    ).toBe(true);
  });

  it("honours a live teacher relationship only where the policy allows teachers", () => {
    const teacher = entry({ relationship: "parent_invited_teacher", via: "legacy" });
    expect(decideFromGrants([teacher], PROGRESS_READ)).toBe(true);
    expect(decideFromGrants([teacher], CLINICAL_PROFILE_READ)).toBe(false);
    expect(decideFromGrants([{ ...teacher, status: "SUSPENDED" }], PROGRESS_READ)).toBe(false);
  });

  it("treats an active caseload as every tier", () => {
    const caseload = entry({ relationship: "district_therapist", via: "caseload" });
    expect(decideFromGrants([caseload], PROGRESS_READ)).toBe(true);
    expect(decideFromGrants([caseload], CLINICAL_PROFILE_READ)).toBe(true);
  });
});

describe("legacyCaregiverPermissionKeys (legacy learner_caregivers.permissions)", () => {
  const catalogueDefault = defaultPermissionsForRelationship("caregiver");

  it("is exported from the package root", () => {
    expect(dbRoot.legacyCaregiverPermissionKeys).toBe(legacyCaregiverPermissionKeys);
  });

  it("keeps the catalogue default when no choice was recorded (NULL / absent / the column default)", () => {
    expect(legacyCaregiverPermissionKeys(null)).toEqual(catalogueDefault);
    expect(legacyCaregiverPermissionKeys(undefined)).toEqual(catalogueDefault);
    expect(legacyCaregiverPermissionKeys(["read_summary", "submit_observations"])).toEqual(catalogueDefault);
    expect(legacyCaregiverPermissionKeys(["submit_observations", "read_summary"])).toEqual(catalogueDefault);
  });

  it("maps a restriction to exactly its catalogue keys", () => {
    expect(legacyCaregiverPermissionKeys(["read_summary"])).toEqual(["caregiver.dashboard.view"]);
    expect(legacyCaregiverPermissionKeys(["submit_observations"])).toEqual(["caregiver.progress.view"]);
    expect(legacyCaregiverPermissionKeys([])).toEqual([]);
  });

  it("passes caregiver catalogue keys through and ignores everything else", () => {
    expect(legacyCaregiverPermissionKeys(["read_summary", "caregiver.goals.view"]).sort()).toEqual(
      ["caregiver.dashboard.view", "caregiver.goals.view"].sort(),
    );
    // A therapist key is not valid for a caregiver; unknown vocabulary never grants.
    expect(legacyCaregiverPermissionKeys(["therapist.goals.view", "everything", 7])).toEqual([]);
    // Not an array: fail closed.
    expect(legacyCaregiverPermissionKeys({ read_summary: true })).toEqual([]);
    expect(legacyCaregiverPermissionKeys("read_summary")).toEqual([]);
  });

  it("a restricted legacy link decides reads on its mapped keys only", () => {
    const restricted = entry({ via: "legacy", permissions: legacyCaregiverPermissionKeys(["read_summary"]) });
    expect(decideFromGrants([restricted], PROGRESS_READ)).toBe(true); // dashboard.view
    expect(decideFromGrants([restricted], dbRoot.IEP_GOALS_READ)).toBe(false);
    expect(decideFromGrants([restricted], dbRoot.SESSIONS_READ)).toBe(false);
    const unrestricted = entry({ via: "legacy", permissions: legacyCaregiverPermissionKeys(null) });
    expect(decideFromGrants([unrestricted], dbRoot.IEP_GOALS_READ)).toBe(true);
    expect(decideFromGrants([unrestricted], CLINICAL_PROFILE_READ)).toBe(false);
  });
});

describe("INTAKE_ASSESSMENT_READ (decision 3, workstream G)", () => {
  it("is exported from the package root as the same object", () => {
    expect(dbRoot.INTAKE_ASSESSMENT_READ).toBe(INTAKE_ASSESSMENT_READ);
  });

  it("maps to the assessments keys, requires the clinical category and excludes teachers", () => {
    expect([...INTAKE_ASSESSMENT_READ.actions]).toEqual(["caregiver.assessments.view", "therapist.assessments.view"]);
    expect([...(INTAKE_ASSESSMENT_READ.sensitiveCategories ?? [])]).toEqual(["clinical"]);
    expect(INTAKE_ASSESSMENT_READ.allowTeacher).toBe(false);
  });

  it("admits a caregiver grant only when it carries the assessments key AND the clinical category", () => {
    // Full-support style: the assessments key plus a clinical permission's category.
    expect(
      decideFromGrants(
        [
          entry({
            permissions: ["caregiver.assessments.view", "caregiver.support_plan.view"],
            sensitiveCategories: ["clinical"],
          }),
        ],
        INTAKE_ASSESSMENT_READ,
      ),
    ).toBe(true);
    // View-only / academic-only: the key without the clinical category.
    expect(decideFromGrants([entry({ permissions: ["caregiver.assessments.view"] })], INTAKE_ASSESSMENT_READ)).toBe(
      false,
    );
    // Clinical scope without the assessments key: no candidate.
    expect(
      decideFromGrants(
        [entry({ permissions: ["caregiver.support_plan.view"], sensitiveCategories: ["clinical"] })],
        INTAKE_ASSESSMENT_READ,
      ),
    ).toBe(false);
    // A suspended grant carrying every key fails closed.
    expect(
      decideFromGrants(
        [
          entry({
            status: "SUSPENDED",
            permissions: ["caregiver.assessments.view", "caregiver.support_plan.view"],
            sensitiveCategories: ["clinical"],
          }),
        ],
        INTAKE_ASSESSMENT_READ,
      ),
    ).toBe(false);
  });

  it("never admits a teacher relationship on its own", () => {
    expect(
      decideFromGrants([entry({ relationship: "parent_invited_teacher", via: "legacy" })], INTAKE_ASSESSMENT_READ),
    ).toBe(false);
  });
});
