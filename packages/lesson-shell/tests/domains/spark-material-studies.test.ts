import { describe, expect, it } from "vitest";
import { materialStudy, deriveMaterialStudy, materialStudySchema } from "../../src/teaching/domains/spark-material-studies.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import { matterModelSchema } from "../../src/teaching/domains/spark-matter.js";
import { resolveSparkTopic } from "../../src/teaching/domains/spark-topic-map.js";

describe("SPARK material studies", () => {
  it("counts actual molecule and extended-unit atoms and derives shell and structure patterns", () => {
    expect(deriveMaterialStudy(materialStudy("molecule", 0)).answer).toBe("H: 2, O: 1");
    expect(deriveMaterialStudy(materialStudy("extended_structure", 1)).answer).toBe("Si: 1, O: 2");
    expect(deriveMaterialStudy(materialStudy("valence", 0)).answer).toBe("1 outer electron");
    expect(deriveMaterialStudy(materialStudy("valence", 1)).answer).toBe("2 outer electrons");
    expect(deriveMaterialStudy(materialStudy("attraction", 0)).answer).toBe("Hexane");
    expect(deriveMaterialStudy(materialStudy("material_design", 0)).answer).toBe("Conducts electricity");
    expect(deriveMaterialStudy(materialStudy("material_job", 0)).answer).toBe("Plastic sheet");
    expect(deriveMaterialStudy(materialStudy("reversible", 0)).answer).toBe("Cooling returns the starting material");
  });
  it("rejects empty and incomplete study records instead of inventing observations", () => {
    const a = materialStudy("attraction", 0);
    expect(materialStudySchema.safeParse({ ...a, samples: [] }).success).toBe(false);
    expect(materialStudySchema.safeParse({ ...a, samples: a.samples.slice(0, 1) }).success).toBe(false);
    expect(materialStudySchema.safeParse({ ...a, samples: a.samples.map(s => ({ ...s, formula: "H0" })) }).success).toBe(false);
  });
  it("uses molecule and extended-structure views for their catalogue skills", () => {
    for (const [id, view] of [["ngss.ms-ps1-1.g6", "molecule"], ["ngss.ms-ps1-1.g6.extended", "extended_structure"]]) {
      const m = matterModelSchema.parse(generateSparkSegment(resolveSparkTopic([id!])!, { segmentId: `review-${view}` })!.model);
      expect(m.guided.state.view).toBe(view); expect(m.guided.ask).toBe("study");
      expect(m.guided.state.derived.display.points).toEqual([]);
    }
  });
});
