import assert from "node:assert/strict";
import { test } from "node:test";
import { graphSkillRefsFor, graphsForSubject } from "../src/services/serving-subject-graphs.js";

test("graphSkillRefsFor returns exact serving-graph membership only", () => {
  const graphs = graphsForSubject("math");
  const uniqueMembership = graphs
    .flatMap((graph) => graph.skills.map((skill) => ({ graph, skillId: skill.id })))
    .find(({ graph, skillId }) =>
      graphs.filter((candidate) => candidate.skills.some((skill) => skill.id === skillId)).length === 1,
    );
  assert.ok(uniqueMembership, "math has a skill declared by exactly one serving graph");
  assert.deepEqual(graphSkillRefsFor("math", uniqueMembership.skillId), [
    { skillGraphId: uniqueMembership.graph.id, skillId: uniqueMembership.skillId },
  ]);

  assert.deepEqual(graphSkillRefsFor("math", "not-a-serving-graph-skill"), []);
  assert.deepEqual(graphSkillRefsFor("math", "4.NF.B.3d"), []);
});
