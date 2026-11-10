import { expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { dumpCadenceScripts } from "../../src/teaching/domains/cadence-dump.js";

it("writes all 249 rows, complete generated scripts and explicit pending markers", () => {
  const directory = mkdtempSync(join(tmpdir(), "cadence-dump-"));
  try {
    const path = process.env.CADENCE_DUMP_PATH || join(directory, "scripts.txt"), dump = dumpCadenceScripts();
    writeFileSync(path, dump); expect(readFileSync(path, "utf8")).toBe(dump);
    expect(dumpCadenceScripts()).toBe(dump);
    expect(dump.match(/\| music_/g)).toHaveLength(249);
    for (const row of CADENCE_TOPIC_MAP) expect(dump).toContain(`${row.skillId} | ${row.label}`);
    for (const field of ["Model 1:", "why:", "Guided prompt:", "Guided choice 1:", "Guided feedback", "Guided hint", "Guided right:", "Claim prompt:", "Claim yes feedback:", "Claim no feedback:", "Reteach 1:", "Fresh prompt:", "Fresh feedback", "Create option", "Reflection", "Guided state:", "Fresh state:"]) expect(dump).toContain(field);
    expect(dump).toContain("PENDING: model kind not implemented"); expect(dump).not.toContain("UNRESOLVED:");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
