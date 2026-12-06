import { describe, it, expect } from "vitest";
import {
  buildDeterministicWritingSuggestion,
  containsForbiddenDecisionClaim,
  extractValidatedModelSuggestion,
  isPurposeAllowedForAudience,
  projectApprovedAdaptiveProfile,
  type PermittedWritingReference,
} from "./writing-assist.js";

describe("writing-assist domain invariants", () => {
  it("enforces audience-to-purpose boundaries strictly", () => {
    expect(isPurposeAllowedForAudience("family_strength", "parent_guardian")).toBe(true);
    expect(isPurposeAllowedForAudience("change_request", "eligible_student")).toBe(true);
    expect(isPurposeAllowedForAudience("staff_response", "parent_guardian")).toBe(false);
    expect(isPurposeAllowedForAudience("classroom_observation", "parent_guardian")).toBe(false);
    expect(isPurposeAllowedForAudience("classroom_observation", "general_education_teacher")).toBe(true);
    expect(isPurposeAllowedForAudience("staff_response", "case_manager")).toBe(true);
    expect(isPurposeAllowedForAudience("family_strength", "general_education_teacher")).toBe(false);
  });

  it("satisfies the synthetic acceptance example for both parent and teacher without conflating home/school or independent/supported", () => {
    const classroomNote: PermittedWritingReference = {
      id: "obs-nov-12",
      kind: "classroom_note",
      label: "Classroom observation (Fraction comparison)",
      excerpt: "Compared three of four fraction pairs with equal-length strips.",
      date: "2026-11-12",
      visibility: "shared",
      revision: null,
      href: "/family/l1/progress",
      channel: "supported",
      supportDetail: "equal-length strips",
    };

    const parentRes = buildDeterministicWritingSuggestion({
      scope: "school_pre_version",
      audience: "parent_guardian",
      purpose: "family_question",
      mode: "help_write",
      currentText: "",
      profile: null,
      references: [classroomNote],
      requestId: "req-parent-1",
      now: new Date("2026-11-22T12:00:00Z"),
    });

    expect(parentRes.sourceKind).toBe("evidence_grounded_starter");
    expect(parentRes.personalized).toBe(true);
    expect(parentRes.proposedWording).toContain("equal-length strips");
    expect(parentRes.proposedWording).toContain("at home");
    expect(parentRes.proposedWording).toContain("without those supports");
    expect(parentRes.proposedWording).not.toMatch(/happened at home|did this at home/i);
    expect(parentRes.references.map((r) => r.id)).toEqual(["obs-nov-12"]);
    expect(parentRes.missingEvidence.length).toBeGreaterThan(0);

    const teacherRes = buildDeterministicWritingSuggestion({
      scope: "school_pre_version",
      audience: "general_education_teacher",
      purpose: "classroom_observation",
      mode: "help_write",
      currentText: "",
      profile: null,
      references: [classroomNote],
      requestId: "req-teacher-1",
      now: new Date("2026-11-22T12:00:00Z"),
    });

    expect(teacherRes.sourceKind).toBe("evidence_grounded_starter");
    expect(teacherRes.personalized).toBe(true);
    expect(teacherRes.proposedWording).toContain("With equal-length strips");
    expect(teacherRes.proposedWording).toContain("2026-11-12");
    expect(teacherRes.proposedWording).toContain("without supports before describing independent performance");
    expect(teacherRes.references.map((r) => r.id)).toEqual(["obs-nov-12"]);
    expect(teacherRes.missingEvidence.length).toBeGreaterThan(0);
  });

  it("produces distinct source-backed wording for two same-grade learners and keeps enrolled grade separate from instructional level", () => {
    const profileA = projectApprovedAdaptiveProfile({
      id: "prof-a",
      reviewStatus: "approved",
      profileVersion: 2,
      enrolledGrade: "Grade 4",
      academicPlacements: { math: { instructionalLevel: "Grade 3" } },
      accommodations: [{ label: "Visual checklist", required: true }],
      synthesisProfile: { strengths: ["Hands-on building"], interests: ["Space robotics"] },
      reviewedAt: new Date("2026-11-10T00:00:00Z"),
      createdAt: new Date("2026-11-01T00:00:00Z"),
    });
    const profileB = projectApprovedAdaptiveProfile({
      id: "prof-b",
      reviewStatus: "approved",
      profileVersion: 1,
      enrolledGrade: "Grade 4",
      academicPlacements: { reading: { instructionalLevel: "Grade 5" } },
      accommodations: [{ label: "Read-aloud audio", required: true }],
      synthesisProfile: { strengths: ["Oral storytelling"], interests: ["Music composition"] },
      reviewedAt: new Date("2026-11-11T00:00:00Z"),
      createdAt: new Date("2026-11-01T00:00:00Z"),
    });

    expect(profileA?.enrolledGrade).toBe("Grade 4");
    expect(profileA?.instructionalLevels.math).toBe("Grade 3");
    expect(profileB?.enrolledGrade).toBe("Grade 4");
    expect(profileB?.instructionalLevels.reading).toBe("Grade 5");

    const resA = buildDeterministicWritingSuggestion({
      scope: "family_private",
      audience: "parent_guardian",
      purpose: "family_strength",
      mode: "help_write",
      currentText: "",
      profile: profileA,
      references: [],
      requestId: "req-a",
    });
    const resB = buildDeterministicWritingSuggestion({
      scope: "family_private",
      audience: "parent_guardian",
      purpose: "family_strength",
      mode: "help_write",
      currentText: "",
      profile: profileB,
      references: [],
      requestId: "req-b",
    });

    expect(resA.proposedWording).toContain("Hands-on building");
    expect(resA.proposedWording).not.toContain("Oral storytelling");
    expect(resB.proposedWording).toContain("Oral storytelling");
    expect(resB.proposedWording).not.toContain("Hands-on building");
  });

  it("excludes unapproved adaptive profiles and marks zero-evidence suggestions as non-personalized starters", () => {
    const unapproved = projectApprovedAdaptiveProfile({
      id: "prof-pending",
      reviewStatus: "pending_review",
      profileVersion: 1,
      enrolledGrade: "Grade 4",
      academicPlacements: { math: { instructionalLevel: "Grade 2" } },
      accommodations: [{ label: "Extra time", required: true }],
      synthesisProfile: { strengths: ["Drawing"] },
      reviewedAt: null,
      createdAt: new Date("2026-11-01T00:00:00Z"),
    });
    expect(unapproved).toBeNull();

    const starter = buildDeterministicWritingSuggestion({
      scope: "family_private",
      audience: "parent_guardian",
      purpose: "family_concern",
      mode: "help_write",
      currentText: "",
      profile: null,
      references: [],
      requestId: "req-empty",
    });
    expect(starter.sourceKind).toBe("starter");
    expect(starter.personalized).toBe(false);
    expect(starter.references).toEqual([]);
    expect(starter.missingEvidence.length).toBeGreaterThan(0);
    expect(starter.disclaimer).toMatch(/not personalized/i);
  });

  it("preserves attributed disagreements and rejects forbidden consent/diagnosis/eligibility model outputs", () => {
    const parentNote: PermittedWritingReference = {
      id: "p-1",
      kind: "parent_input",
      label: "Family note",
      excerpt: "My child struggled with reading homework at home.",
      date: "2026-11-15",
      visibility: "shared",
      revision: null,
      href: null,
    };
    const classNote: PermittedWritingReference = {
      id: "c-1",
      kind: "classroom_note",
      label: "Classroom note",
      excerpt: "Completed independent reading passage in class.",
      date: "2026-11-16",
      visibility: "shared",
      revision: null,
      href: null,
      channel: "independent",
    };

    const res = buildDeterministicWritingSuggestion({
      scope: "school_version_bound",
      audience: "parent_guardian",
      purpose: "family_question",
      mode: "help_write",
      currentText: "",
      profile: null,
      references: [parentNote, classNote],
      requestId: "req-conflict",
    });
    expect(res.disagreements.length).toBe(1);
    expect(res.disagreements[0]).toContain("parent note (2026-11-15)");
    expect(res.disagreements[0]).toContain("classroom note (2026-11-16)");

    expect(containsForbiddenDecisionClaim("I hereby consent to all services.")).toBe(true);
    expect(containsForbiddenDecisionClaim("The child is officially diagnosed with ADHD.")).toBe(true);
    expect(containsForbiddenDecisionClaim("You could try a restraint during meltdowns.")).toBe(true);
    expect(containsForbiddenDecisionClaim("Her screaming is escape-maintained.")).toBe(true);

    const rejected = extractValidatedModelSuggestion(
      {
        action: "draft_parent_summary",
        answer: [{ text: "I hereby consent to these services.", label: "ai_summary", cites: [], material: false }],
        sufficiency: "ok",
        missing: [],
        conflicts: [],
        refusal: null,
        proposal: null,
        reasonCodes: [],
        model: "m",
        modelVersion: "1",
        promptVersion: "1",
        deploymentId: "d",
        hostingMode: "hosted",
      },
      [classNote],
    );
    expect(rejected).toBeNull();

    // Unauthorized citation IDs are stripped; only permitted IDs survive.
    const filtered = extractValidatedModelSuggestion(
      {
        action: "draft_parent_summary",
        answer: [
          {
            text: "Could we review the November 16 reading note together?",
            label: "ai_summary",
            cites: [
              { evidenceId: "c-1", kind: "goal_observation" },
              { evidenceId: "foreign-secret-999", kind: "team_observation" },
            ],
            material: true,
          },
        ],
        sufficiency: "ok",
        missing: [],
        conflicts: [],
        refusal: null,
        proposal: null,
        reasonCodes: [],
        model: "m",
        modelVersion: "1",
        promptVersion: "1",
        deploymentId: "d",
        hostingMode: "hosted",
      },
      [classNote],
    );
    expect(filtered?.citedRefs.map((r) => r.id)).toEqual(["c-1"]);
  });
});
