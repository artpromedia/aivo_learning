import { expect, it } from "vitest";
import { ATLAS_TOPIC_MAP, generateAtlasTeachingSegment, atlasCopy } from "../../src/teaching/domains/atlas.js";
import { ATLAS_FAMILY_01 } from "../../src/teaching/domains/atlas-family-01.js";
import { ATLAS_FAMILY_02_06 } from "../../src/teaching/domains/atlas-family-02-06.js";
import { ATLAS_FAMILY_07_09 } from "../../src/teaching/domains/atlas-family-07-09.js";
import { ATLAS_FAMILY_10_11 } from "../../src/teaching/domains/atlas-family-10-11.js";

it.each(["ATL-01", "ATL-02", "ATL-03", "ATL-04", "ATL-05", "ATL-06", "ATL-07", "ATL-08", "ATL-09", "ATL-10", "ATL-11"])("closes %s with no unresolved or missing specifications", family => {
  const rows = ATLAS_TOPIC_MAP.filter(r => r.family === family);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.filter(r => r.status !== "mapped" || !r.spec).map(r => r.skillId)).toEqual([]);
});
for (const [id, spec] of Object.entries({ ...ATLAS_FAMILY_01, ...ATLAS_FAMILY_02_06, ...ATLAS_FAMILY_07_09, ...ATLAS_FAMILY_10_11 })) it(`${id} authors its evidence task`, () => {
  const segment = generateAtlasTeachingSegment(spec, { segmentId: "authored" });
  expect(segment).not.toBeNull();
  for (const line of atlasCopy(segment!)) expect(line.length, line).toBeLessThanOrEqual(280);
});
