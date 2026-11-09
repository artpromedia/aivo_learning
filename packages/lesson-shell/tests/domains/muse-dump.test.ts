import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dumpMuseScripts } from "../../src/teaching/domains/muse-dump.js";

it("dumps every mapped topic with complete implemented scripts and honest pending markers", () => {
  const dump = dumpMuseScripts();
  writeFileSync(`${homedir()}/muse-scripts.txt`, dump);
  expect(dump.match(/\| art_/g)).toHaveLength(245);
  expect(dump).toContain('"create"'); expect(dump).toContain("PENDING");
});
