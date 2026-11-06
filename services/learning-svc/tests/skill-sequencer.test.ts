/**
 * Skill-graph sequencing (Phase 3, G4): the walk climbs from the delivery
 * band toward the enrolled grade, respects prerequisites, skips mastered
 * skills, rotates recents, and works for EVERY tutor subject in the catalog.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { graphsForSubject, pickNextSkill } from "../src/services/skill-sequencer.js";
import { TUTORS } from "@aivo/brand";

test("every tutor domain in the catalog has at least one skill graph", () => {
  const missing: string[] = [];
  for (const tutor of Object.values(TUTORS)) {
    if (graphsForSubject((tutor as { domain: string }).domain).length === 0) {
      missing.push((tutor as { domain: string }).domain);
    }
  }
  assert.deepEqual(missing, [], `tutor domains without a skill graph: ${missing.join(", ")}`);
});

test("every tutor domain yields a next skill at every K-8 delivery band", () => {
  const holes: string[] = [];
  for (const tutor of Object.values(TUTORS)) {
    const domain = (tutor as { domain: string }).domain;
    for (const band of ["K", "1", "2", "3", "4", "5", "6", "7", "8"]) {
      const pick = pickNextSkill({
        subject: domain,
        deliveryLevel: band,
        gradeTarget: band,
        masteredSkillIds: new Set(),
      });
      if (!pick) holes.push(`${domain}@${band}`);
    }
  }
  assert.deepEqual(holes, [], `subject/band cells with no available skill: ${holes.join(", ")}`);
});

test("the canonical learner: grade-4 math delivered at 2 gets a skill inside [2..4]", () => {
  const pick = pickNextSkill({
    subject: "Mathematics",
    deliveryLevel: "2",
    gradeTarget: "4",
    masteredSkillIds: new Set(),
  });
  assert.ok(pick);
  assert.ok(["2", "3", "4"].includes(pick!.gradeBand), `got band ${pick!.gradeBand}`);
});

test("mastering skills advances the walk instead of repeating", () => {
  const first = pickNextSkill({
    subject: "Mathematics",
    deliveryLevel: "2",
    gradeTarget: "4",
    masteredSkillIds: new Set(),
  })!;
  const second = pickNextSkill({
    subject: "Mathematics",
    deliveryLevel: "2",
    gradeTarget: "4",
    masteredSkillIds: new Set([first.skillId]),
  })!;
  assert.notEqual(second.skillId, first.skillId);
});

test("a skill whose prerequisite is unmastered INSIDE the window is not served first", () => {
  const graphs = graphsForSubject("Mathematics");
  const all = graphs.flatMap((g) => g.skills);
  // Find a skill with an in-window prerequisite to prove gating.
  const gated = all.find((s) =>
    (s.prerequisites ?? []).some((p) => all.some((o) => o.id === p && o.gradeBand === s.gradeBand)),
  );
  if (!gated) return; // seeds without intra-band prereqs — nothing to prove
  const pick = pickNextSkill({
    subject: "Mathematics",
    deliveryLevel: gated.gradeBand,
    gradeTarget: gated.gradeBand,
    masteredSkillIds: new Set(),
  });
  assert.ok(pick);
  assert.notEqual(pick!.skillId, gated.id);
});

test("recent skills rotate out when alternatives exist", () => {
  const first = pickNextSkill({
    subject: "Mathematics",
    deliveryLevel: "2",
    gradeTarget: "4",
    masteredSkillIds: new Set(),
  })!;
  const rotated = pickNextSkill({
    subject: "Mathematics",
    deliveryLevel: "2",
    gradeTarget: "4",
    masteredSkillIds: new Set(),
    recentSkillIds: new Set([first.skillId]),
  })!;
  assert.notEqual(rotated.skillId, first.skillId);
});

test("Harmony's lesson-shell registry subject maps to the SEL graphs (B23/C3)", () => {
  // "Feelings & SEL" used to slug to "feelings-and-sel" and match ZERO
  // graphs, so Harmony's contract never had a planner target.
  const ids = graphsForSubject("Feelings & SEL").map((g) => g.id);
  for (const expected of ["casel-sel-k2", "casel-sel-3-12", "sel-k12-depth", "prek-sel-foundations"]) {
    assert.ok(ids.includes(expected), `missing SEL graph ${expected}; got ${ids.join(", ")}`);
  }
});

test("Harmony yields a planner target at every K-12 band (B23/C3)", () => {
  const holes: string[] = [];
  for (const band of ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]) {
    const pick = pickNextSkill({
      subject: "Feelings & SEL",
      deliveryLevel: band,
      gradeTarget: band,
      masteredSkillIds: new Set(),
    });
    if (!pick) holes.push(band);
  }
  assert.deepEqual(holes, [], `Harmony bands with no available skill: ${holes.join(", ")}`);
});

test("draft graphs never enter serving selection (K12-2 coverage-matrix regression)", () => {
  // K12-2 registered six k12w1-*-k-8 DRAFT graphs spanning K-8. Because a
  // K-8 span sorts before every grade-banded production graph, their
  // unreviewed skills displaced template-bound picks the moment serving
  // read SEED_GRAPHS unfiltered. graphsForSubject must expose only
  // servable (non-draft) graphs.
  for (const domain of ["Mathematics", "Science", "Feelings & SEL"]) {
    const drafts = graphsForSubject(domain).filter((g) => g.status === "draft");
    assert.deepEqual(
      drafts.map((g) => g.id),
      [],
      `${domain} serving selection sees draft graph(s): ${drafts.map((g) => g.id).join(", ")}`,
    );
  }
});

test("a fresh grade-3 math learner's pick comes from a non-draft graph", () => {
  const pick = pickNextSkill({
    subject: "Mathematics",
    deliveryLevel: "3",
    gradeTarget: "3",
    masteredSkillIds: new Set(),
  });
  assert.ok(pick, "no pick for fresh grade-3 math learner");
  const graph = graphsForSubject("Mathematics").find((g) =>
    g.skills.some((s) => s.id === pick.skillId),
  );
  assert.ok(graph, `pick ${pick.skillId} not found in any servable math graph`);
  assert.notEqual(graph.status, "draft", `pick ${pick.skillId} came from draft graph ${graph.id}`);
});
