import { describe, expect, it } from "vitest";
import {
  CONSTRUCT_VARIANTS,
  TEACHING_DOMAINS,
  TEACHING_STUDIOS,
  batchTwoResult,
  compareShaded,
  fractionLabel,
  isEqualPartition,
  isRenderableTeachingSegment,
  isUnitFractionPick,
  partitionGeometry,
  realizeText,
  teachingSegmentSchema,
  variantCopy,
  variantForInterest,
} from "../src/teaching-segment.js";
import { isScoredKind, stepSchema } from "../src/types.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";

const n4 = NOVA_TEMPLATES[0]!.lesson.steps.find((s) => s.id === "n4")!;

describe("teaching-segment/v1 math engine", () => {
  it.each([
    [6, 9, "y = 2/3x"],
    [2, 5, "y = 2/5x"],
    [-6, 9, "y = −2/3x"],
    [6, -9, "y = −2/3x"],
    [3, 3, "y = x"],
    [0, 3, "y = 0"],
  ])("keeps the proportional rule for (%s, %s) exact", (a, b, expected) => {
    expect(batchTwoResult("ratio_table", { focus: "proportional_graph", a, b })).toBe(expected);
  });

  it("labels equal partitions from the model and refuses to name an unequal part", () => {
    expect(fractionLabel({ parts: 4, shaded: [0] })).toBe("1/4");
    expect(fractionLabel({ parts: 3, shaded: [0, 2] })).toBe("2/3");
    expect(fractionLabel({ parts: 3, weights: [2, 1, 1], shaded: [1] })).toBeNull();
    expect(isEqualPartition({ parts: 3, weights: [1, 1, 1] })).toBe(true);
  });

  it("computes exact geometry and comparisons", () => {
    expect(partitionGeometry({ parts: 4 }).map((p) => p.size)).toEqual([0.25, 0.25, 0.25, 0.25]);
    expect(partitionGeometry({ parts: 3, weights: [2, 1, 1] })[0]).toEqual({ index: 0, start: 0, size: 0.5 });
    expect(compareShaded({ parts: 3, shaded: [0] }, { parts: 4, shaded: [0] })).toBe(1);
    expect(compareShaded({ parts: 6, shaded: [0, 1, 2] }, { parts: 2, shaded: [0] })).toBe(0);
  });

  it("guided check accepts exactly one part", () => {
    expect(isUnitFractionPick(3, [1])).toBe(true);
    expect(isUnitFractionPick(3, [])).toBe(false);
    expect(isUnitFractionPick(3, [0, 1])).toBe(false);
    expect(isUnitFractionPick(3, [3])).toBe(false);
  });
});

describe("profile-interest realizations", () => {
  it("maps supported interests to construct-valid variants and never invents one", () => {
    expect(variantForInterest("trains", "area_part_whole")).toBe("train_cargo");
    expect(variantForInterest("Oranges", "area_part_whole")).toBe("orange");
    expect(variantForInterest("apple", "area_part_whole")).toBe("apple");
    expect(variantForInterest("dinosaurs", "area_part_whole")).toBeNull();
    expect(variantForInterest(null, "area_part_whole")).toBeNull();
    expect(CONSTRUCT_VARIANTS.area_part_whole).not.toContain("train_cars" as never);
  });

  it("realizes nouns without touching numbers", () => {
    expect(realizeText("One of 4 equal {parts} of the {whole} is 1/4.", { nouns: { whole: "orange", wholes: "oranges", part: "slice", parts: "slices" } })).toBe(
      "One of 4 equal slices of the orange is 1/4.",
    );
  });

  it("rejects a model without a plain variant or with an unequal cut claimed equal", () => {
    const seg = structuredClone(n4.teaching!);
    seg.model.variants = seg.model.variants.filter((v) => v.variant !== "plain");
    expect(teachingSegmentSchema.safeParse(seg).success).toBe(false);
    const lie = structuredClone(n4.teaching!);
    lie.model.misconception!.claimHolds = true;
    expect(teachingSegmentSchema.safeParse(lie).success).toBe(false);
  });
});

describe("Nova comparing-fractions Learn segment", () => {
  it("is a valid, renderable, unscored teach-step demonstration", () => {
    expect(n4.kind).toBe("teach");
    expect(isScoredKind(n4.kind)).toBe(false);
    expect(stepSchema.safeParse(n4).success).toBe(true);
    expect(isRenderableTeachingSegment(n4.teaching)).toBe(true);
    expect(isRenderableTeachingSegment(n4.teaching, [])).toBe(false);
  });

  it("starts from one whole and models equal parts and a unit fraction before comparing", () => {
    const beats = n4.teaching!.model.beats;
    expect(beats[0]!.wholes).toEqual([{ parts: 1, shaded: [] }]);
    expect(beats.findIndex((b) => b.action === "split")).toBeLessThan(beats.findIndex((b) => b.action === "highlight"));
    const quarter = beats.find((b) => b.id === "quarter")!;
    expect(fractionLabel(quarter.wholes[0]!)).toBe("1/4");
    expect(beats.at(-1)!.action).toBe("align");
  });

  it("offers train, orange and apple realizations of the same single-whole construct", () => {
    const model = n4.teaching!.model;
    expect(model.variants.map((v) => v.variant).sort()).toEqual(["apple", "orange", "plain", "train_cargo"]);
    expect(variantCopy(model, "train_cargo").nouns.whole).toBe("cargo panel");
    expect(variantCopy(model, null).variant).toBe("plain");
  });
});

describe("domain studios", () => {
  it("covers all sixteen domains with fourteen tutor identities", () => {
    expect(Object.keys(TEACHING_STUDIOS).sort()).toEqual([...TEACHING_DOMAINS].sort());
    expect(new Set(Object.values(TEACHING_STUDIOS).map((s) => s.tutor)).size).toBe(14);
  });
});
