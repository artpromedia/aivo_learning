import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { LINGUA_TOPIC_MAP, generateLinguaTeachingSegment } from "../../src/teaching/domains/lingua.js";

it("dumps every mapped script when requested", () => {
  const scripts = LINGUA_TOPIC_MAP.filter(r => r.binding === "mapped").map(row => `${row.family} ${row.skillId}\n${JSON.stringify(generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "dump" }), null, 2)}`);
  expect(scripts.length).toBeGreaterThan(0);
  if (process.env.LINGUA_DUMP === "1") {
    const directory = join(homedir(), "lingua-work");
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "lingua-scripts-dump.txt"), scripts.join("\n\n"));
  }
});
