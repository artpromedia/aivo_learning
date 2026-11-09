/**
 * Test helper: keep a learner's generic walk on an UNAUTHORED target.
 *
 * skill-sequencer/4 (owner decision 2026-11-06): under authored-only serving
 * the generic walk prefers skills an authored lesson teaches (target or
 * bridge). Fixtures that exercise the BAND HEURISTIC (recency-steered,
 * unbound template selection) need the walk to land on a skill no authored
 * lesson teaches, as it did before the preference. This computes, from the
 * sequencer itself (never a hand-written list), every skill the preference
 * would pick in the learner's window; a fixture records current mastery of
 * them (masteryAfter, two observations) so the walk moves past them.
 */
import assert from "node:assert/strict";
import { authoredLessonPreference, decideNextSkill, graphsForSubject } from "../../src/services/skill-sequencer.js";

export function authoredSkillsToMaster(tutor: string, subject: string, grade: string): string[] {
  const prefer = authoredLessonPreference(tutor);
  const byId = new Map(graphsForSubject(subject).flatMap((g) => g.skills.map((sk) => [sk.id, sk] as const)));
  const mastered = new Set<string>();
  const next = () =>
    decideNextSkill({ subject, deliveryLevel: grade, gradeTarget: grade, masteredSkillIds: mastered, preferSkill: prefer }).selected;
  for (let i = 0; i < 40; i++) {
    const pick = next();
    const skill = pick ? byId.get(pick.skillId) : undefined;
    if (!skill || prefer(skill) === null) break;
    mastered.add(skill.id);
  }
  const settled = next();
  assert.ok(settled && prefer(byId.get(settled.skillId)!) === null, `${tutor}@${grade}: the walk settles on an unauthored target`);
  return [...mastered];
}

/**
 * Session rows recording current mastery of `skillIds` (masteryMinObservations
 * = 2, days old so fresh, and OLDER than any recency-steering row a fixture
 * inserts with hour offsets, so the 3-session recency window is unchanged).
 */
export function masteryEvidenceRows(base: { tenantId: string; learnerId: string; tutorSku: string }, skillIds: readonly string[]) {
  if (skillIds.length === 0) return [];
  const masteryAfter = Object.fromEntries(skillIds.map((id) => [id, 95]));
  return [2, 1].map((daysAgo) => {
    const completedAt = new Date(Date.now() - daysAgo * 86_400_000);
    return {
      ...base,
      subject: "seeded",
      status: "COMPLETED",
      contentType: "LESSON",
      startedAt: new Date(completedAt.getTime() - 600_000),
      completedAt,
      durationSeconds: 600,
      masteryAfter,
      sessionData: { lessonShell: { templateId: "seed-mastery-evidence", lesson: { skillCode: "seed-mastery" }, state: {} } },
    };
  });
}
