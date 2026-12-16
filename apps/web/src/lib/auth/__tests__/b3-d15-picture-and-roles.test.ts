import { describe, it, expect } from "vitest";
import {
  LEARNER_PICTURE_KEYS,
  resolveLearnerPictureKey,
  stableFallbackPictureKey,
} from "../learner-picture";
import { isUnmappedProvisionableRole, roleHome, roleHomeAdmitsRole } from "../roles";
import { mapIdentityRole, mapIdentityRoleStrict } from "../identity";
import {
  DISTRICT_PROVISIONABLE_ROLES,
  PAUSED_PROVISIONABLE_ROLES,
} from "../../../../../../services/identity-svc/src/lib/provisionable-roles";

describe("D15 B1.B2 (AU-10): stable learner sign-in picture", () => {
  it("uses stored picture:<key> when present in an existing learner field", () => {
    expect(resolveLearnerPictureKey({ id: "learner-a", avatarUrl: "picture:star" })).toBe("star");
    expect(resolveLearnerPictureKey({ id: "learner-b", avatarColor: "picture:turtle" })).toBe("turtle");
    expect(resolveLearnerPictureKey({ id: "learner-c", pictureKey: "moon" })).toBe("moon");
  });

  it("derives a stable fallback from learner.id so adding/removing/reordering siblings never shifts pictures", () => {
    const listBefore = [
      { id: "learner-alpha", avatarColor: "#6366f1" },
      { id: "learner-beta", avatarColor: "#0ea5e9" },
      { id: "learner-gamma", avatarColor: "#10b981" },
    ];
    const listAfterRemovalAndReorder = [
      { id: "learner-gamma", avatarColor: "#10b981" },
      { id: "learner-alpha", avatarColor: "#6366f1" },
    ];

    const alphaBefore = resolveLearnerPictureKey(listBefore[0]!);
    const gammaBefore = resolveLearnerPictureKey(listBefore[2]!);
    expect(LEARNER_PICTURE_KEYS).toContain(alphaBefore);
    expect(resolveLearnerPictureKey(listAfterRemovalAndReorder[1]!)).toBe(alphaBefore);
    expect(resolveLearnerPictureKey(listAfterRemovalAndReorder[0]!)).toBe(gammaBefore);
    expect(stableFallbackPictureKey("learner-alpha")).toBe(alphaBefore);
  });
});

describe("D15 Choices 7 & 7b (B1.7, B1.7b): support role admission & paused provisioning", () => {
  it("admits case_manager and counselor to /therapist and paraprofessional to read-only /teacher/students while existing sessions keep working", () => {
    expect(mapIdentityRole("CASE_MANAGER")).toBe("case_manager");
    expect(mapIdentityRole("COUNSELOR")).toBe("counselor");
    expect(mapIdentityRole("PARAPROFESSIONAL")).toBe("paraprofessional");
    expect(roleHome("case_manager")).toBe("/staff/me/caseload");
    expect(roleHome("counselor")).toBe("/staff/me/caseload");
    expect(roleHome("paraprofessional")).toBe("/teacher/students");
    expect(roleHomeAdmitsRole("case_manager")).toBe(true);
    expect(roleHomeAdmitsRole("counselor")).toBe(true);
    expect(roleHomeAdmitsRole("paraprofessional")).toBe(true);

    // Sessions already issued for every existing role continue to resolve cleanly.
    for (const existingRole of [
      "parent",
      "caregiver",
      "teacher",
      "therapist",
      "district_admin",
      "sponsor_admin",
      "school_admin",
      "sped_lead",
      "learner",
    ] as const) {
      expect(roleHome(existingRole)).toMatch(/^\//);
      expect(roleHomeAdmitsRole(existingRole)).toBe(true);
    }
  });

  it("pauses new provisioning of INTERVENER and SCHOOL_NURSE without breaking unmapped-role handling", () => {
    expect(PAUSED_PROVISIONABLE_ROLES).toEqual(["INTERVENER", "SCHOOL_NURSE"]);
    expect(DISTRICT_PROVISIONABLE_ROLES).not.toContain("INTERVENER");
    expect(DISTRICT_PROVISIONABLE_ROLES).not.toContain("SCHOOL_NURSE");
    expect(mapIdentityRoleStrict("INTERVENER")).toBeNull();
    expect(mapIdentityRoleStrict("SCHOOL_NURSE")).toBeNull();
    expect(isUnmappedProvisionableRole("INTERVENER")).toBe(true);
    expect(isUnmappedProvisionableRole("SCHOOL_NURSE")).toBe(true);
  });
});
