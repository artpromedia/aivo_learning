import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPARK_TOPIC_MAP, resolveSparkTopic, type SparkTopicRow } from "../../src/teaching/domains/spark-topic-map.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import { teachingSegmentSchema, isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { SparkKind } from "../../src/teaching/domains/spark-schema.js";

export const PENDING_KINDS = new Set<SparkKind>(["life_process", "inheritance_lab", "food_web", "rock_record", "sky_model", "earth_cycle"]);
const UNRESOLVED = ["ngss.3-5-ets1-1", "ngss.hs-ets1-1", "ngss.hs-ets1-2", "ngss.hs-ets1-4", "ngss.k-2-ets1-1", "ngss.k-2-ets1-2", "ngss.ms-ets1-1.g6", "ngss.ms-ets1-3.g6", "ngss.ms-ets1-4.g6"];
describe("SPARK catalogue crosswalk", () => {
  it("matches all 252 science catalogue skills and universe references exactly", () => {
    const catalogue = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8"));
    const science = catalogue.skills.filter((s: { subject: string }) => s.subject === "science");
    expect(science).toHaveLength(252);
    expect(SPARK_TOPIC_MAP).toHaveLength(252);
    expect(new Set(SPARK_TOPIC_MAP.map(r => r.skillId)).size).toBe(252);
    expect(SPARK_TOPIC_MAP.map(r => r.skillId).sort()).toEqual(science.map((s: { id: string }) => s.id).sort());
    for (const skill of science) {
      const row = resolveSparkTopic([skill.id])!;
      expect(row.universeIds).toEqual(skill.universeRefs ?? []);
      expect(row.grade).toBe(skill.gradeBand);
      expect(row.subDomain).toBe(skill.subDomain);
      for (const id of row.universeIds) {
        const firstAlias = SPARK_TOPIC_MAP.find(candidate => candidate.universeIds.some(alias => alias === id));
        expect(resolveSparkTopic([id.toUpperCase()])).toBe(firstAlias);
      }
    }
    expect(resolveSparkTopic(["unknown"])).toBeNull();
    expect(resolveSparkTopic([])).toBeNull();
  });
  it("pins unresolved rows and the curriculum-review owner", () => {
    const unresolved = SPARK_TOPIC_MAP.filter(r => r.status === "unresolved");
    expect(unresolved.map(r => r.skillId)).toEqual(UNRESOLVED);
    for (const row of unresolved) expect(row.unresolvedReason).toBe("engineering design practice outside SPARK families; owner: forge/curriculum review");
  });
  it("generates schema-valid, renderable teaching for every implemented row", () => {
    for (const row of SPARK_TOPIC_MAP as readonly SparkTopicRow[]) {
      if (row.status === "unresolved") continue;
      expect(row.spec).not.toBeNull();
      if (PENDING_KINDS.has(row.kind!)) { expect(generateSparkSegment(row, { segmentId: "pending" })).toBeNull(); continue; }
      expect(["fair_test", "measurement_lab", "particle_matter", "reaction_ledger", "force_motion", "energy_bar", "wave_lab", "circuit_bench"]).toContain(row.kind);
      const segment = generateSparkSegment(row, { segmentId: `coverage:${row.skillId}`.slice(0, 80) });
      expect(segment, row.skillId).not.toBeNull();
      expect(teachingSegmentSchema.safeParse(segment).success, row.skillId).toBe(true);
      expect(isRenderableTeachingSegment(segment, ["fair_test", "measurement_lab", "particle_matter", "reaction_ledger", "force_motion", "energy_bar", "wave_lab", "circuit_bench"]), row.skillId).toBe(true);
    }
  });
});
