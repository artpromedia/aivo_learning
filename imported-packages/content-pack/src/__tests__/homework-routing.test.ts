import { describe, expect, it } from "vitest";
import { CANONICAL_SUBJECTS } from "../domain-capabilities.js";
import { routeHomework } from "../homework-routing.js";

describe("homework orchestration", () => {
  it.each(CANONICAL_SUBJECTS)(
    "routes governed %s classification to its capability",
    (subject) => {
      const result = routeHomework({
        captureArtifactRef: "artifact:capture-1",
        classifiedSubject: subject,
        identifiedSkillRef: `skill:${subject}:1`,
        classContextRef: "class-context:1",
        requestedBehavior: "GUIDE",
      });
      expect(result.status).toBe("ROUTED");
      if (result.status === "ROUTED") {
        expect(result.subject).toBe(subject);
        expect(result.evidenceSubject).toBe(subject);
        expect(result.capability.subject).toBe(subject);
        expect(result.guidancePolicy).toBe("SCAFFOLD_WITHOUT_ANSWER_DUMPING");
      }
    },
  );

  it("does not guess missing governed classification or class context", () => {
    expect(
      routeHomework({
        captureArtifactRef: "artifact:1",
        requestedBehavior: "GUIDE",
      }),
    ).toEqual({
      status: "UNAVAILABLE",
      reason: "CLASSIFICATION_REQUIRED",
    });
    expect(
      routeHomework({
        captureArtifactRef: "artifact:1",
        classifiedSubject: "math",
        identifiedSkillRef: "skill:math:1",
        requestedBehavior: "GUIDE",
      }),
    ).toEqual({ status: "UNAVAILABLE", reason: "CLASS_CONTEXT_REQUIRED" });
  });

  it("blocks answer dumping before routing", () => {
    expect(
      routeHomework({
        captureArtifactRef: "artifact:1",
        requestedBehavior: "REVEAL_ANSWER",
      }),
    ).toEqual({
      status: "UNAVAILABLE",
      reason: "ANSWER_DUMPING_BLOCKED",
    });
  });
});
