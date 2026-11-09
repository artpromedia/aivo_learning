import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dumpVigorScripts } from "../../src/teaching/domains/vigor-dump.js";
it("writes every mapped script or an explicit pending kind", () => {
  const dump = dumpVigorScripts();
  writeFileSync(`${homedir()}/vigor-scripts.txt`, dump);
  expect(dump.match(/\| (?:pe_|health_)/g)).toHaveLength(227);
  expect(dump).toContain('"apply"'); expect(dump).toContain("PENDING: decision_scene not implemented yet");
});
