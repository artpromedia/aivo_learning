import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { HARMONY_TOPIC_MAP, generateHarmonyTeachingSegment, harmonyTeachingSegmentSchema, harmonyCopyIssues } from "../../src/teaching/domains/harmony.js";

it("dumps and copy-audits all 209 full scripts without committing generated output", () => {
  const scripts = HARMONY_TOPIC_MAP.map(row => {
    expect(row.binding).toBe("mapped");
    const segment = generateHarmonyTeachingSegment(row.kind, row.spec!, { segmentId: "full-script-dump" });
    expect(segment, row.skillId).not.toBeNull();
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(harmonyCopyIssues(segment!), row.skillId).toEqual([]);
    return { skillId: row.skillId, grade: row.grade, family: row.family, model: segment!.model };
  });
  expect(scripts).toHaveLength(209);
  const path = fileURLToPath(new URL("../../node_modules/.cache/harmony/all-topics.txt", import.meta.url));
  const archive = join(homedir(), "harmony-dumps", "all-topics.txt");
  mkdirSync(dirname(path), { recursive: true });
  mkdirSync(dirname(archive), { recursive: true });
  const text = scripts.map(script => JSON.stringify(script, (key, value) => key === "state" ? undefined : value, 2)).join("\n\n");
  writeFileSync(path, text + "\n", "utf8");
  copyFileSync(path, archive);
  expect(readFileSync(archive, "utf8")).toBe(text + "\n");
  console.log(`Harmony full-script dump: ${path}\nPersistent copy: ${archive}\nTopics: ${scripts.length}; copy-lint issues: 0`);
});
