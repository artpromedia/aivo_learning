import { expect, it } from "vitest";
import { ATLAS_TOPIC_MAP, generateAtlasTeachingSegment, atlasCopy } from "../../src/teaching/domains/atlas.js";
import { ATLAS_FAMILY_01 } from "../../src/teaching/domains/atlas-family-01.js";

it.each(["ATL-01"])("closes %s with no unresolved or missing specifications", family => {
  const rows = ATLAS_TOPIC_MAP.filter(r => r.family === family);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.filter(r => r.status !== "mapped" || !r.spec).map(r => r.skillId)).toEqual([]);
});
for (const [id, spec] of Object.entries(ATLAS_FAMILY_01)) it(`${id} authors its evidence task`, () => {
  const segment = generateAtlasTeachingSegment(spec, { segmentId: "authored" });
  expect(segment).not.toBeNull();
  for (const line of atlasCopy(segment!)) expect(line.length, line).toBeLessThanOrEqual(280);
});
