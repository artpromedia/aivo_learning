import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { cadenceTeachingDomain } from "../../src/teaching/domains/cadence.js";
import { teachingSegmentSchema } from "../../src/teaching-segment.js";

for (const path of ["apps/web/src/components/learner/lesson-shell/teaching/domains/cadence", "apps/mobile/src/components/teaching/domains/cadence"]) {
  it("keeps all fifteen render fixtures engine-valid in " + path, () => {
    const archive = JSON.parse(readFileSync(new URL("../../../../" + path + "/fixtures.test-data.json", import.meta.url), "utf8"));
    const segments = JSON.parse(JSON.stringify(archive.segments), (_key, value: unknown) => {
      if (value && typeof value === "object" && "$state" in value && typeof value.$state === "number") return archive.states[value.$state];
      return value;
    }) as { model: { kind: string } }[];
    expect(segments).toHaveLength(15);
    for (const segment of segments) {
      expect(cadenceTeachingDomain.modelSchemas.some(schema => schema.safeParse(segment.model).success), segment.model.kind).toBe(true);
      expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
    }
  });
}
