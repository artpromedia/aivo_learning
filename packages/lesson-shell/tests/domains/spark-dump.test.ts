import { existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { sparkTopicScripts } from "../../src/teaching/domains/spark-dump.js";

it("dumps every science topic and its full implemented script", () => {
  const dump = sparkTopicScripts();
  expect(dump.match(/^## /gm)).toHaveLength(252);
  expect(dump).toContain("MISCONCEPTION:");
  expect(dump).toContain("FRESH:");
  if (process.env.SPARK_DUMP === "1") {
    const dir = join(homedir(), "spark-work");
    expect(existsSync(dir)).toBe(true);
    const path = join(dir, "spark-scripts-dump.txt");
    writeFileSync(path, dump, "utf8");
    console.log(`Wrote 252 topic scripts/statuses to ${path}`);
  }
});
