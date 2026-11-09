import { describe, expect, it } from "vitest";
import { computeSemanticDiff, hasSemanticChanges } from "./diff.js";
import { draftWith, objective } from "./__tests__/helpers.js";

describe("semantic diff", () => {
  it("first sync (no previous) is all adds", () => {
    const next = draftWith([objective("A.1"), objective("A.2")]);
    const { document, counts } = computeSemanticDiff(null, next);
    expect(counts.objectivesAdded).toBe(2);
    expect(counts.standardsAdded).toBe(2);
    expect(counts.objectivesRemoved).toBe(0);
    expect(document.previous).toBeNull();
    expect(hasSemanticChanges(counts)).toBe(true);
  });

  it("identical drafts have no changes (position is irrelevant)", () => {
    const a = draftWith([objective("A.1"), objective("A.2")]);
    const b = draftWith([objective("A.2"), objective("A.1")]); // reordered
    const { counts } = computeSemanticDiff(a, b);
    expect(hasSemanticChanges(counts)).toBe(false);
  });

  it("detects changed official statements verbatim", () => {
    const a = draftWith([objective("A.1")]);
    const b = draftWith([objective("A.1", { officialText: "Reworded statement." })]);
    const { document, counts } = computeSemanticDiff(a, b);
    expect(counts.statementsChanged).toBe(1);
    expect(document.statementsChanged[0]!.before?.officialText).toBe(
      "Official statement for A.1.",
    );
    expect(document.statementsChanged[0]!.after?.officialText).toBe("Reworded statement.");
  });

  it("detects grade-mapping, prerequisite and requirement changes as facets", () => {
    const a = draftWith([objective("A.1"), objective("A.2")]);
    const b = draftWith([
      objective("A.1", { nativeGradeBands: ["Grade 4"], normalizedGradeBands: ["4"] }),
      objective("A.2", { prerequisiteKeys: ["a-1"], requirement: "optional" }),
    ]);
    const { document, counts } = computeSemanticDiff(a, b);
    expect(counts.gradeMappingsChanged).toBe(1);
    expect(counts.prerequisitesChanged).toBe(1);
    expect(counts.objectivesChanged).toBe(2);
    expect(document.gradeMappingsChanged[0]!.upstreamId).toBe("A.1");
  });

  it("detects removed standards", () => {
    const a = draftWith([objective("A.1"), objective("A.2")]);
    const b = draftWith([objective("A.1")]);
    const { counts, document } = computeSemanticDiff(a, b);
    expect(counts.objectivesRemoved).toBe(1);
    expect(document.standardsRemoved[0]!.upstreamId).toBe("A.2");
  });

  it("detects license and attribution changes", () => {
    const a = draftWith([objective("A.1")]);
    const b = draftWith([objective("A.1")]);
    b.license = { ...b.license, attribution: "New attribution line.", modelTrainingUseAllowed: true };
    const { document, counts } = computeSemanticDiff(a, b);
    expect(document.attributionChanged).toBe(true);
    expect(document.licenseChanged).toBe(true);
    expect(counts.licenseChanged).toBe(1);
  });

  it("detects effective-date changes at subject level", () => {
    const a = draftWith([objective("A.1")]);
    a.subjects[0]!.effectiveFrom = "2026-09-01";
    const b = draftWith([objective("A.1")]);
    b.subjects[0]!.effectiveFrom = "2027-09-01";
    const { counts } = computeSemanticDiff(a, b);
    expect(counts.effectiveDatesChanged).toBe(1);
  });

  it("classifies parser-only reprocesses via changeOrigin", () => {
    const a = draftWith([objective("A.1")]);
    const b = draftWith([objective("A.1")]);
    const { document } = computeSemanticDiff(a, b, { changeOrigin: "parser_only" });
    expect(document.changeOrigin).toBe("parser_only");
  });
});
