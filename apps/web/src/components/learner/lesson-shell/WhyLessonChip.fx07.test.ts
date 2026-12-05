/**
 * FX07: the class claim follows the server's objective binding, never
 * provenance alone. Bound (target) → "from your class this week"; bridge →
 * "getting ready for your class topic"; unbound / open topic / practice /
 * probe / absent → no class claim.
 */
import { describe, it, expect } from "vitest";
import { classAlignmentOf, goalObjectiveRole, pickWhyLessonSentence } from "./WhyLessonChip";

const classSession = { curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { unit: "Fractions" } };

describe("FX07 binding-aware class chip", () => {
  it("target binding claims the class topic", () => {
    expect(pickWhyLessonSentence(classSession, "target")).toEqual({ kind: "classTarget", unit: "Fractions" });
  });

  it("bridge binding says it builds toward the class topic", () => {
    expect(pickWhyLessonSentence(classSession, "bridge")).toEqual({ kind: "classBridge", unit: "Fractions" });
  });

  it.each(["unbound", "open_topic", null, undefined] as const)("%s binding makes no class claim", (role) => {
    expect(pickWhyLessonSentence(classSession, role)).toEqual({ kind: "fallback" });
  });

  it("a bound serve without a class-plan source makes no class claim", () => {
    expect(classAlignmentOf("jurisdictional_curriculum", "target")).toBeNull();
    expect(classAlignmentOf(null, "target")).toBeNull();
    expect(classAlignmentOf("school_curriculum", "bridge")).toBe("bridge");
  });

  it("practice and probe goals claim no objective role", () => {
    expect(goalObjectiveRole({ kind: "practice", role: "target" })).toBeNull();
    expect(goalObjectiveRole({ kind: "probe", role: "target" })).toBeNull();
    expect(goalObjectiveRole({ kind: "objective", role: "bridge" })).toBe("bridge");
    expect(goalObjectiveRole({ role: "target" })).toBe("target");
    expect(goalObjectiveRole({ kind: "objective", role: "unbound" })).toBeNull();
    expect(goalObjectiveRole(null)).toBeNull();
  });

  it("AG7 (I1): a Studio provenance payload never infers a class claim client-side", () => {
    const studioSession = {
      curriculumSource: "lesson_studio_assignment",
      curriculumProvenance: {
        curriculumSource: "lesson_studio_assignment",
        unitTitle: "Fractions on a number line",
        objectiveBinding: { state: "bound", classClaimAllowed: true },
      },
    };
    expect(classAlignmentOf("lesson_studio_assignment", "target")).toBeNull();
    expect(pickWhyLessonSentence(studioSession, "target")).toEqual({ kind: "fallback" });
    expect(pickWhyLessonSentence(studioSession, "unbound")).toEqual({ kind: "fallback" });
  });
});
