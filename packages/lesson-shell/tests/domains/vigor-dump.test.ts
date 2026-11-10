import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dumpVigorScripts } from "../../src/teaching/domains/vigor-dump.js";
it("writes all 227 implemented scripts without pending markers", () => {
  const dump = dumpVigorScripts();
  writeFileSync(`${homedir()}/vigor-scripts.txt`, dump);
  expect(dump.match(/\| (?:pe_|health_)/g)).toHaveLength(227);
  expect(dump).toContain('"apply"'); expect(dump).toContain('"decision_scene"');
  expect(dump.includes("PENDING")).toBe(false);
  for (const kind of ["object_trajectory", "tactics_board", "effort_planner"]) expect(dump).toContain(`"kind": "${kind}"`);
});
