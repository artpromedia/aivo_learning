import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ATLAS_TOPIC_MAP, atlasCopy, generateAtlasTeachingSegment } from "../../src/teaching/domains/atlas.js";

it("dumps every Atlas topic only when explicitly requested", () => {
  if (process.env.ATLAS_DUMP !== "1") return;
  const output = ATLAS_TOPIC_MAP.map(row => {
    const segment = row.spec ? generateAtlasTeachingSegment(row.spec, { segmentId: "audit" }) : null;
    return [`# ${row.skillId} | ${row.grade} | ${row.kind ?? "unresolved"}`, segment ? atlasCopy(segment).join("\n") : row.reason ?? "GENERATION FAILED", segment ? JSON.stringify(segment, null, 2) : ""].join("\n");
  }).join("\n\n");
  writeFileSync("/home/ubuntu/atlas/scripts-dump.txt", output);
  expect(output).toContain(ATLAS_TOPIC_MAP[0]!.skillId);
});
