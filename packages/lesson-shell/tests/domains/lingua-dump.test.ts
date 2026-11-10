import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { LINGUA_TOPIC_MAP, generateLinguaTeachingSegment } from "../../src/teaching/domains/lingua.js";

it("dumps every mapped script when requested", () => {
  const scripts = LINGUA_TOPIC_MAP.filter(r => r.binding === "mapped").map(row => `${row.family} ${row.skillId}\n${JSON.stringify(generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "dump" }), null, 2)}`);
  expect(scripts).toHaveLength(228);
  expect(scripts.filter(s => s.startsWith("lingua-10 "))).toHaveLength(36);
  for (const script of scripts.filter(s => s.startsWith("lingua-10 "))) expect(script).toContain('"mediationChoice"');
  expect(scripts.filter(s => s.startsWith("lingua-08 "))).toHaveLength(21);
  for (const script of scripts.filter(s => s.startsWith("lingua-08 "))) expect(script).toContain('"composerChoice"');
  expect(scripts.filter(s => s.startsWith("lingua-02 "))).toHaveLength(23);
  for (const script of scripts.filter(s => s.startsWith("lingua-02 "))) expect(script).toContain('"scriptChoice"');
  expect(scripts.filter(s => s.startsWith("lingua-04 "))).toHaveLength(16);
  for (const script of scripts.filter(s => s.startsWith("lingua-04 "))) expect(script).toContain('"lexicalChoice"');
  expect(scripts.filter(s => s.startsWith("lingua-05 "))).toHaveLength(9);
  for (const script of scripts.filter(s => s.startsWith("lingua-05 "))) expect(script).toContain('"formCandidate"');
  expect(scripts.filter(s => s.startsWith("lingua-01 "))).toHaveLength(3);
  for (const script of scripts.filter(s => s.startsWith("lingua-01 "))) expect(script).toContain('"entry"');
  if (process.env.LINGUA_DUMP === "1") {
    const directory = join(homedir(), "lingua-work");
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "lingua-scripts-dump.txt"), scripts.join("\n\n"));
  }
});
