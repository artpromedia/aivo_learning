/**
 * P8 whole-learner scorer registration (database-independent). Every one of
 * the 23 schemas is registered; scored exemplars grade correct from the
 * server-held payload; reflective/participation families never grade.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { WHOLE_LEARNER_EXEMPLARS } from "../../../packages/content-pack/src/whole-learner-exemplars.js";
import { WHOLE_LEARNER_SCHEMAS, WHOLE_LEARNER_UNSCORED } from "@aivo/lesson-shell";
import { DOMAIN_SCORERS, domainScorerFor, SCORER_VERSION } from "../src/services/domain-scorers.js";

const UNSCORED: ReadonlySet<string> = new Set(WHOLE_LEARNER_UNSCORED);

test("P8: all 23 whole-learner schemas are registered next to the existing families", () => {
  assert.equal(WHOLE_LEARNER_SCHEMAS.length, 23);
  for (const schema of WHOLE_LEARNER_SCHEMAS) assert.ok(domainScorerFor(schema), `missing scorer for ${schema}`);
  for (const schema of ["CHR-SEQ@v1", "ATL-MAP@v1", "CAD-BEAT@v1", "CAD-NOTE@v1", "NOVA-RATIO@v1", "SAGE-COMP@v1", "HAR-ID@v1", "ECHO-COMM@v1"]) assert.ok(DOMAIN_SCORERS[schema], schema);
  assert.equal(SCORER_VERSION, "domain-scorer@v3");
});

test("P8: scored exemplars grade correct; reflective/participation exemplars stay inconclusive", () => {
  for (const ex of WHOLE_LEARNER_EXEMPLARS) {
    const result = DOMAIN_SCORERS[ex.domainTask.schema]!(ex.response.value, { payload: ex.domainTask.payload });
    const expected = UNSCORED.has(ex.domainTask.schema) ? "inconclusive" : "correct";
    assert.equal(result, expected, ex.id);
  }
});

test("P8: unscored families never grade even when the item metadata claims scored", () => {
  for (const ex of WHOLE_LEARNER_EXEMPLARS.filter((e) => UNSCORED.has(e.domainTask.schema))) {
    const result = DOMAIN_SCORERS[ex.domainTask.schema]!(ex.response.value, { payload: ex.domainTask.payload, scored: true });
    assert.equal(result, "inconclusive", ex.id);
  }
});

test("P8: bad shapes are malformed, a missing/invalid server payload is invalid", () => {
  for (const schema of WHOLE_LEARNER_SCHEMAS) {
    const ex = WHOLE_LEARNER_EXEMPLARS.find((e) => e.domainTask.schema === schema)!;
    assert.equal(DOMAIN_SCORERS[schema]!({ unexpected: true }, { payload: ex.domainTask.payload }), "malformed", schema);
    assert.equal(DOMAIN_SCORERS[schema]!(ex.response.value, {}), "invalid", schema);
  }
});

test("P8: a wrong scored answer is not_yet (keep work), never incorrect", () => {
  const ex = WHOLE_LEARNER_EXEMPLARS.find((e) => e.domainTask.schema === "COMP-ROUT@v1")!;
  const order = [...(ex.response.value as { order: string[] }).order].reverse();
  assert.equal(DOMAIN_SCORERS["COMP-ROUT@v1"]!({ order }, { payload: ex.domainTask.payload }), "not_yet");
});
