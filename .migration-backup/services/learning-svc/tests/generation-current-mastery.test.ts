/**
 * D-B — the current mastery prepare forwards to lesson generation, as a pure
 * function. Precedence mirrors the session's mastery start (IX02): the
 * planned skill's OWN durable evidence (independent masteryAfter, keyed by
 * graph skill id) first, then the subject aggregate read under the family
 * key `masteryBySkill` actually uses; ai-svc's 0–1 scale; undefined (the
 * field omitted) when neither exists — never a fabricated prior.
 *
 * The route wiring is proven end to end against Postgres in
 * tests/generation-current-mastery.integration.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { generationCurrentMastery } from "../src/services/skill-evidence-state.js";

const SKILL = "ccss-math.4.NBT.B.4";
const adaptation = (masteryBySkill: Record<string, number>) => ({ subject: "Math", masteryBySkill });

test("the subject aggregate is read under the family key, not the skill id", () => {
  assert.equal(generationCurrentMastery({ adaptation: adaptation({ math: 55 }), skillEvidence: null, skillId: SKILL }), 0.55);
});

test("the planned skill's own durable evidence wins over the subject aggregate", () => {
  const evidence = new Map([[SKILL, { latestScore: 42 }], ["ccss-math.3.NF.A.1", { latestScore: 90 }]]);
  assert.equal(generationCurrentMastery({ adaptation: adaptation({ math: 55 }), skillEvidence: evidence, skillId: SKILL }), 0.42);
});

test("another skill's evidence is never borrowed", () => {
  const evidence = new Map([["ccss-math.3.NF.A.1", { latestScore: 90 }]]);
  assert.equal(generationCurrentMastery({ adaptation: adaptation({ math: 55 }), skillEvidence: evidence, skillId: SKILL }), 0.55);
});

test("nothing known → undefined (the request omits current_mastery)", () => {
  assert.equal(generationCurrentMastery({ adaptation: adaptation({}), skillEvidence: new Map(), skillId: SKILL }), undefined);
  assert.equal(generationCurrentMastery({ adaptation: adaptation({ math: 55 }), skillEvidence: null, skillId: null }), 0.55);
});
