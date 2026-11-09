import { describe, expect, it } from "vitest";
import {
  canAcceptDpa,
  canApproveProfileRecommendation,
  explainProfileRecommendationApprovalRefusal,
  canExportDistrictCompliance,
  canManageDistrictHierarchy,
  canManageSchoolRoster,
  canMutateBrainGovernanceFields,
  canMutateLearnerProfile,
  canReadLearnerProfile,
  canReadParentPrivateNotes,
  canRunSisImport,
  canSubmitTeacherObservation,
  canViewClassLearners,
  canViewDistrictAnalytics,
} from "../role-policy.js";

describe("role policy", () => {
  it("parent can approve profile recommendations", () => {
    expect(canApproveProfileRecommendation("parent")).toBe(true);
  });

  it("teacher cannot approve profile recommendations", () => {
    expect(canApproveProfileRecommendation("teacher")).toBe(false);
  });

  it("district admin cannot approve profile recommendations", () => {
    expect(canApproveProfileRecommendation("district_admin")).toBe(false);
  });

  it("district admin cannot mutate learner profile", () => {
    expect(canMutateLearnerProfile("district_admin")).toBe(false);
  });

  it("teacher can submit observations", () => {
    expect(canSubmitTeacherObservation("teacher")).toBe(true);
  });

  it("teacher cannot mutate brain governance fields", () => {
    expect(canMutateBrainGovernanceFields("teacher")).toBe(false);
  });

  it("parent can mutate brain governance fields", () => {
    expect(canMutateBrainGovernanceFields("parent")).toBe(true);
  });

  it("learner cannot mutate brain governance fields", () => {
    expect(canMutateBrainGovernanceFields("learner")).toBe(false);
  });

  it("district admin can view district analytics", () => {
    expect(canViewDistrictAnalytics("district_admin")).toBe(true);
  });

  it("learner cannot view district analytics", () => {
    expect(canViewDistrictAnalytics("learner")).toBe(false);
  });

  it("district admin cannot read parent private notes", () => {
    expect(canReadParentPrivateNotes("district_admin")).toBe(false);
  });

  it("school admin cannot read parent private notes", () => {
    expect(canReadParentPrivateNotes("school_admin")).toBe(false);
  });

  it("parent can read parent private notes", () => {
    expect(canReadParentPrivateNotes("parent")).toBe(true);
  });

  it("returns false when role is undefined", () => {
    expect(canReadLearnerProfile(undefined)).toBe(false);
    expect(canApproveProfileRecommendation(undefined)).toBe(false);
    expect(canMutateLearnerProfile(undefined)).toBe(false);
  });
});

describe("district-mode role policy", () => {
  it("district admin can manage hierarchy", () => {
    expect(canManageDistrictHierarchy("district_admin")).toBe(true);
    expect(canManageDistrictHierarchy("school_admin")).toBe(false);
    expect(canManageDistrictHierarchy("teacher")).toBe(false);
  });

  it("school admin can manage roster but cannot manage hierarchy", () => {
    expect(canManageSchoolRoster("school_admin")).toBe(true);
    expect(canManageSchoolRoster("teacher")).toBe(false);
  });

  it("teacher can view class learners", () => {
    expect(canViewClassLearners("teacher")).toBe(true);
    expect(canViewClassLearners("parent")).toBe(false);
  });

  it("only district admin and platform admin can run SIS import", () => {
    expect(canRunSisImport("district_admin")).toBe(true);
    expect(canRunSisImport("platform_admin")).toBe(true);
    expect(canRunSisImport("school_admin")).toBe(false);
    expect(canRunSisImport("teacher")).toBe(false);
    expect(canRunSisImport("parent")).toBe(false);
  });

  it("only district admin can accept the DPA", () => {
    expect(canAcceptDpa("district_admin")).toBe(true);
    expect(canAcceptDpa("school_admin")).toBe(false);
    expect(canAcceptDpa("platform_admin")).toBe(false);
  });

  it("district admin can export compliance reports", () => {
    expect(canExportDistrictCompliance("district_admin")).toBe(true);
    expect(canExportDistrictCompliance("teacher")).toBe(false);
  });
});

// ── F-42: sponsor-org admins are district-equivalent ────────────────────────

describe("sponsor-org admin role policy (nonprofit_admin / foundation_admin)", () => {
  const sponsorRoles = ["nonprofit_admin", "foundation_admin"] as const;

  for (const role of sponsorRoles) {
    it(`${role} is district-equivalent for read/manage/analytics helpers`, () => {
      // Mirrors district_admin exactly.
      expect(canReadLearnerProfile(role)).toBe(canReadLearnerProfile("district_admin"));
      expect(canViewDistrictAnalytics(role)).toBe(canViewDistrictAnalytics("district_admin"));
      expect(canManageDistrictHierarchy(role)).toBe(canManageDistrictHierarchy("district_admin"));
      expect(canManageSchoolRoster(role)).toBe(canManageSchoolRoster("district_admin"));
      expect(canViewClassLearners(role)).toBe(canViewClassLearners("district_admin"));
      expect(canRunSisImport(role)).toBe(canRunSisImport("district_admin"));
      expect(canAcceptDpa(role)).toBe(canAcceptDpa("district_admin"));
      expect(canExportDistrictCompliance(role)).toBe(
        canExportDistrictCompliance("district_admin"),
      );
      expect(canReadParentPrivateNotes(role)).toBe(canReadParentPrivateNotes("district_admin"));
    });

    it(`${role} positively can manage hierarchy, roster, SIS import, DPA, analytics`, () => {
      expect(canManageDistrictHierarchy(role)).toBe(true);
      expect(canManageSchoolRoster(role)).toBe(true);
      expect(canViewClassLearners(role)).toBe(true);
      expect(canRunSisImport(role)).toBe(true);
      expect(canAcceptDpa(role)).toBe(true);
      expect(canViewDistrictAnalytics(role)).toBe(true);
      expect(canExportDistrictCompliance(role)).toBe(true);
    });

    it(`${role} cannot mutate learner profiles, approve recommendations, or read parent private notes`, () => {
      expect(canMutateLearnerProfile(role)).toBe(false);
      expect(canApproveProfileRecommendation(role)).toBe(false);
      expect(
        canApproveProfileRecommendation(role, {
          recType: "delivery_level_change",
          policy: { teacherApproval: true, caregiverApproval: true },
        }),
      ).toBe(false);
      expect(canReadParentPrivateNotes(role)).toBe(false);
      expect(canMutateBrainGovernanceFields(role)).toBe(false);
    });
  }
});

// ── Wave C (G5): role × type × tenant-policy approval matrix ────────────────

describe("canApproveProfileRecommendation — delegation matrix (Wave C)", () => {
  const delegated = { teacherApproval: true, caregiverApproval: true };
  const parentOnly = { teacherApproval: false, caregiverApproval: false };

  it("parents always pass — with or without context, any type, even affectsIep", () => {
    expect(canApproveProfileRecommendation("parent")).toBe(true);
    expect(
      canApproveProfileRecommendation("parent", {
        recType: "delivery_level_change",
        affectsIep: true,
        policy: parentOnly,
      }),
    ).toBe(true);
  });

  it("teachers pass only for instructional types in opted-in tenants", () => {
    expect(
      canApproveProfileRecommendation("teacher", {
        recType: "delivery_level_change",
        policy: delegated,
      }),
    ).toBe(true);
    // Policy off → no.
    expect(
      canApproveProfileRecommendation("teacher", {
        recType: "delivery_level_change",
        policy: parentOnly,
      }),
    ).toBe(false);
    // No policy supplied (B2C default) → no.
    expect(
      canApproveProfileRecommendation("teacher", { recType: "delivery_level_change" }),
    ).toBe(false);
    // Non-instructional type → no, even when delegated.
    expect(
      canApproveProfileRecommendation("teacher", {
        recType: "sensory_setting_change",
        policy: delegated,
      }),
    ).toBe(false);
    // Legacy call without context → no.
    expect(canApproveProfileRecommendation("teacher")).toBe(false);
  });

  it("caregivers pass only for regulation/sensory types in opted-in tenants", () => {
    expect(
      canApproveProfileRecommendation("caregiver", {
        recType: "self_regulation_support_add",
        policy: delegated,
      }),
    ).toBe(true);
    expect(
      canApproveProfileRecommendation("caregiver", {
        recType: "sensory_setting_change",
        policy: delegated,
      }),
    ).toBe(true);
    expect(
      canApproveProfileRecommendation("caregiver", {
        recType: "delivery_level_change",
        policy: delegated,
      }),
    ).toBe(false);
    expect(
      canApproveProfileRecommendation("caregiver", {
        recType: "self_regulation_support_add",
        policy: parentOnly,
      }),
    ).toBe(false);
  });

  it("IEP-affecting recommendations NEVER delegate", () => {
    expect(
      canApproveProfileRecommendation("teacher", {
        recType: "delivery_level_change",
        affectsIep: true,
        policy: delegated,
      }),
    ).toBe(false);
    expect(
      canApproveProfileRecommendation("caregiver", {
        recType: "sensory_setting_change",
        affectsIep: true,
        policy: delegated,
      }),
    ).toBe(false);
  });

  it("other roles never approve regardless of policy", () => {
    for (const role of [
      "learner",
      "school_admin",
      "district_admin",
      "nonprofit_admin",
      "foundation_admin",
      "platform_admin",
      "service",
    ] as const) {
      expect(
        canApproveProfileRecommendation(role, {
          recType: "delivery_level_change",
          policy: delegated,
        }),
      ).toBe(false);
    }
  });
});

// ── Typed approval refusals (E1): the UI must be able to tell "this role can
// never decide this" from "your district has not delegated this yet" from
// "this goes through the IEP process". ─────────────────────────────────────

describe("explainProfileRecommendationApprovalRefusal — typed refusal codes", () => {
  const delegated = { teacherApproval: true, caregiverApproval: true };
  const parentOnly = { teacherApproval: false, caregiverApproval: false };

  it("returns null whenever canApproveProfileRecommendation allows (parent, delegated teacher)", () => {
    expect(explainProfileRecommendationApprovalRefusal("parent")).toBeNull();
    expect(
      explainProfileRecommendationApprovalRefusal("parent", {
        recType: "delivery_level_change",
        affectsIep: true,
      }),
    ).toBeNull();
    expect(
      explainProfileRecommendationApprovalRefusal("teacher", {
        recType: "delivery_level_change",
        policy: delegated,
      }),
    ).toBeNull();
  });

  it("approval_role_not_allowed: a role that can never decide (admin, learner, unknown)", () => {
    for (const role of ["school_admin", "district_admin", "learner", "therapist"] as const) {
      const refusal = explainProfileRecommendationApprovalRefusal(role, {
        recType: "delivery_level_change",
        policy: delegated,
      });
      expect(refusal?.code).toBe("approval_role_not_allowed");
      expect(refusal?.reason.length).toBeGreaterThan(10);
    }
    expect(explainProfileRecommendationApprovalRefusal(undefined)?.code).toBe(
      "approval_role_not_allowed",
    );
  });

  it("approval_role_not_allowed: a delegable role on a type outside its delegable set, even when delegated", () => {
    expect(
      explainProfileRecommendationApprovalRefusal("teacher", {
        recType: "sensory_setting_change",
        policy: delegated,
      })?.code,
    ).toBe("approval_role_not_allowed");
    expect(
      explainProfileRecommendationApprovalRefusal("caregiver", {
        recType: "delivery_level_change",
        policy: delegated,
      })?.code,
    ).toBe("approval_role_not_allowed");
  });

  it("delegation_not_enabled: the role could decide this type if the district delegated it", () => {
    expect(
      explainProfileRecommendationApprovalRefusal("teacher", {
        recType: "delivery_level_change",
        policy: parentOnly,
      })?.code,
    ).toBe("delegation_not_enabled");
    // No policy supplied (B2C default) is the same answer.
    expect(
      explainProfileRecommendationApprovalRefusal("teacher", { recType: "mastery_adjustment" })
        ?.code,
    ).toBe("delegation_not_enabled");
    expect(
      explainProfileRecommendationApprovalRefusal("caregiver", {
        recType: "sensory_setting_change",
        policy: { teacherApproval: true, caregiverApproval: false },
      })?.code,
    ).toBe("delegation_not_enabled");
  });

  it("iep_process_required: a delegable type on an IEP-affecting row, delegated or not", () => {
    for (const policy of [delegated, parentOnly]) {
      expect(
        explainProfileRecommendationApprovalRefusal("teacher", {
          recType: "delivery_level_change",
          affectsIep: true,
          policy,
        })?.code,
      ).toBe("iep_process_required");
    }
  });

  it("agrees with canApproveProfileRecommendation on the full role x type x policy x IEP matrix", () => {
    const roles = [
      "parent",
      "teacher",
      "caregiver",
      "school_admin",
      "district_admin",
      "learner",
      "service",
      undefined,
    ] as const;
    const types = [
      "delivery_level_change",
      "tutor_strategy_change",
      "preferred_surface_change",
      "mastery_adjustment",
      "self_regulation_support_add",
      "sensory_setting_change",
      "accommodation_add",
      "functioning_level_change",
      undefined,
    ];
    const policies = [
      delegated,
      parentOnly,
      { teacherApproval: true, caregiverApproval: false },
      { teacherApproval: false, caregiverApproval: true },
      undefined,
    ];
    for (const role of roles)
      for (const recType of types)
        for (const policy of policies)
          for (const affectsIep of [false, true]) {
            const ctx = { recType, policy, affectsIep };
            const allowed = canApproveProfileRecommendation(role as never, ctx);
            const refusal = explainProfileRecommendationApprovalRefusal(role as never, ctx);
            expect(refusal === null, JSON.stringify({ role, ...ctx })).toBe(allowed);
          }
  });
});
