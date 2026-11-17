import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveDeepRoute } from "../routeParity.ts";
import { currentEntry, initialNavState, navigate } from "../navigation/navState.ts";

for (const tutor of ["nova", "spark", "sage"]) {
  test(`Today exact resume binds ${tutor} rather than the Sage default`, () => {
    const resolved = resolveDeepRoute("learner", ["learner", "stage", tutor], { source: "internal_link", query: { resume: "run-2", graphSkillId: "skill-1", assignmentVersion: "3", holidayItem: "holiday-1" } });
    assert.equal(resolved?.status, "match");
    if (!resolved || resolved.status !== "match") return;
    assert.equal(resolved.intent.query.resume, "run-2");
    assert.equal(resolved.intent.query.graphSkillId, "skill-1");
    const state = navigate(initialNavState("home"), "stage", new Set(["home"]), { intent: resolved.intent });
    assert.equal(currentEntry(state).stageTutor, tutor);
    assert.equal(currentEntry(state).intent?.query.resume, "run-2");
  });
}
