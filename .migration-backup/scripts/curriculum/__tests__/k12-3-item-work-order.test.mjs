import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { buildItemWorkOrder, generateItemWorkOrder } from "../k12-3-item-work-order.mjs";
import { writeBankV3 } from "../item-bank-v3.mjs";

const skillId = "ccss.math.4.nbt.a.3";
const itemKey = `k12.v3.${skillId}.e0.easier`;
const skill = {
  id: skillId, subject: "math", gradeBand: "4", subDomain: "place-value", label: "Round to a place",
  summary: "I can round a whole number.", universeRefs: ["u.math.4.round", "u.math.4.round-alt"],
  evidenceStatements: ["Rounds a number", "Identifies the deciding digit"], entryPoint: true,
};
const covered = (id, extra) => ({ id, subject: "math", grade: "4", ...extra,
  layers: { skill: { complete: true, skillIds: [skillId] }, items: { complete: true } } });
const coverage = { entries: [
  covered("u.math.4.round"), covered("u.math.4.round-alt"),
  covered("u.math.4.excluded", { excludedApproved: true }), covered("u.math.adult", { grade: "ADULT" }),
  { id: "u.math.4.blocked", subject: "math", grade: "4", excludedProposed: true,
    layers: { skill: { complete: false, reason: "no skill" } } },
] };
const catalogue = { skills: [skill] };
const crosswalk = { entries: [{ graphId: "unmapped" }, { graphId: "needs_review" }, { graphId: skillId }] };
const bank = { bankId: "assessment-bank-v3", version: 3, status: "draft", provenance: "ai_drafted", reviewer: null, items: [{
  itemKey, skillId, evidenceStatement: 0, difficulty: "easier", gradeBand: "4", subject: "math",
  provenance: "ai_drafted", reviewer: null, prompt: "Round 47 to the nearest ten.",
  response: { kind: "constructed", exemplar: "50", criteria: ["Identifies 50 as the nearest multiple of ten."] },
}] };

test("work order deduplicates shared skills and counts only explicitly drafted v3 slots", () => {
  const order = buildItemWorkOrder(catalogue, coverage, crosswalk, bank);
  assert.deepEqual(order.summary, { skills: 1, statements: 2, slots: 6, drafted: 1, missing: 5,
    skillLayerBlockedEntries: 1, unmappedLegacyIds: 1 });
  assert.deepEqual(order.rows[0].universeRefs, ["u.math.4.round", "u.math.4.round-alt"]);
  assert.deepEqual(order.rows[0].statements.map((statement) => statement.slots), [
    { easier: itemKey, on_level: null, harder: null },
    { easier: null, on_level: null, harder: null },
  ]);
  assert.deepEqual(order.bySubjectGrade["math|4"], { skills: 1, statements: 2, slots: 6, drafted: 1 });
  assert.equal(order.skillLayerBlockedEntries[0].reason, "owner exclusion proposal pending");
});

test("a linked draft skill outside the current work order fails", () => {
  assert.throws(() => buildItemWorkOrder(catalogue, { entries: [] }, crosswalk, bank), /outside the skill-complete/);
});

test("drift check catches changes and leaves the checked file untouched", (t) => {
  const root = mkdtempSync(join(tmpdir(), "k12-item-order-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, data) => {
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data));
  };
  put("packages/skill-graphs/data/catalogue.generated.json", catalogue);
  put("docs/curriculum/k12-coverage-report.json", coverage);
  put("packages/skill-graphs/data/skill-id-crosswalk.json", crosswalk);
  writeBankV3(root, bank);
  assert.throws(() => generateItemWorkOrder({ root, check: true }), /stale/);
  generateItemWorkOrder({ root });
  assert.doesNotThrow(() => generateItemWorkOrder({ root, check: true }));
  const out = join(root, "docs/curriculum/k12-3/item-work-order.json");
  writeFileSync(out, "out of date\n");
  assert.throws(() => generateItemWorkOrder({ root, check: true }), /stale/);
  assert.equal(readFileSync(out, "utf8"), "out of date\n");
});
