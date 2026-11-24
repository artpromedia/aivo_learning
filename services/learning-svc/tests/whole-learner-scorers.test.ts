/**
 * P8 whole-learner scorer registration (database-independent). Every one of
 * the 23 schemas is registered; scored exemplars grade correct from the
 * server-held payload; reflective/participation families never grade.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { WHOLE_LEARNER_EXEMPLARS } from "../../../packages/content-pack/src/whole-learner-exemplars.js";
import { BANKED_DOMAIN_RESPONSE_VERSION, BANKED_RESPONSE_SCHEMAS, WHOLE_LEARNER_SCHEMAS, WHOLE_LEARNER_UNSCORED } from "@aivo/lesson-shell";
import { DOMAIN_SCORERS, domainScorerFor, SCORER_VERSION } from "../src/services/domain-scorers.js";
import { interpretBankedDomainResponse } from "../src/services/banked-domain-response.js";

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

test("C6: the banked-response boundary leaves every whole-learner schema and every other scored family to its own scorer", () => {
  assert.deepEqual([...BANKED_RESPONSE_SCHEMAS], ["CAD-NOTE@v1", "CAD-BEAT@v1", "SAGE-COMP@v1", "ECHO-COMM@v1", "HAR-ID@v1"]);
  // A canonical-looking answer of another family means nothing here.
  const canonicalLooking = { responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "note_identification", noteId: "mi" };
  // CR-A: the explicitly unscored alternative is the one canonical value read
  // for EVERY banked schema (it was left to the scorer before): the learner's
  // pass, never an answer, so no scorer of any family ever sees it.
  const pass = { responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "unscored_alternate", reason: "learner_choice" };
  const assertPass = (item: Parameters<typeof interpretBankedDomainResponse>[0], label: string) => {
    const read = interpretBankedDomainResponse(item, pass);
    assert.ok(read, label);
    assert.equal(read.schema, item.schema, label);
    assert.equal(read.status, "unscored_alternate", label);
    assert.equal(read.disposition, "unscored", label);
    assert.equal(read.scorerValue, undefined, label);
  };
  for (const ex of WHOLE_LEARNER_EXEMPLARS) {
    const item = { schema: ex.domainTask.schema, version: 1, construct: ex.domainTask.construct, scoringMode: "auto", payload: ex.domainTask.payload, answerKey: { payload: ex.domainTask.payload } };
    assert.equal(interpretBankedDomainResponse(item, ex.response.value), null, ex.id);
    assert.equal(interpretBankedDomainResponse(item, canonicalLooking), null, ex.id);
    assertPass(item, ex.id);
  }
  for (const schema of ["CHR-SEQ@v1", "ATL-MAP@v1", "NOVA-RATIO@v1", "PIXEL-CODE@v1"]) {
    const item = { schema, version: 1, construct: "c", scoringMode: "auto", payload: {}, answerKey: {} };
    assert.equal(interpretBankedDomainResponse(item, canonicalLooking), null, schema);
    assertPass(item, schema);
  }
});

test("P8: a wrong scored answer is not_yet (keep work), never incorrect", () => {
  const ex = WHOLE_LEARNER_EXEMPLARS.find((e) => e.domainTask.schema === "COMP-ROUT@v1")!;
  const order = [...(ex.response.value as { order: string[] }).order].reverse();
  assert.equal(DOMAIN_SCORERS["COMP-ROUT@v1"]!({ order }, { payload: ex.domainTask.payload }), "not_yet");
});
