/**
 * Per-graph-skill BASELINE evidence for the lesson planner (BD-3 item 4).
 *
 * The baseline finalizer (assessment-svc) writes one baseline_skill_evidence
 * row per answered item that carries a skill-graph id. Right after discovery
 * the learner has NO completed lessons, so the planner's session-derived
 * evidence is empty and the first objective used to walk down blindly from
 * the subject band. These rows are the honest bridge: a calibrated item the
 * learner missed is credible gap evidence; one they answered independently
 * and correctly is "met" for the prerequisite walk (never session-grade
 * MASTERY — a single MCQ does not make `masteredSkillIds`); a skip is a
 * self-regulation move and stays "unknown", never a gap.
 *
 * Precedence: session evidence always wins — the caller only fills skills
 * the sessions say nothing about. With no baseline rows the map is empty and
 * behaviour is exactly today's.
 */
import { and, desc, eq } from "drizzle-orm";
import { baselineSkillEvidence } from "@aivo/db";
import { canonicalSubjectKey } from "@aivo/scoring";
import type { PrerequisiteEvidenceStatus } from "@aivo/pedagogy";

export interface BaselineEvidenceRow {
  graphSkillId: string;
  subject: string;
  outcome: string;
  sessionId: string;
  createdAt: Date | string | null;
}

/**
 * Pure classification — exported for tests. Newest session wins per skill;
 * within it: both correct and incorrect observed → "conflicting"; any
 * incorrect → "gap"; any correct → "met"; skips alone → nothing (unknown).
 */
export function classifyBaselineSkillEvidence(
  rows: readonly BaselineEvidenceRow[],
  subject: string | null,
): Map<string, PrerequisiteEvidenceStatus> {
  const wantedSubject = subject ? (canonicalSubjectKey(subject) ?? subject) : null;
  // Keep only the newest session's rows per skill so a re-baseline replaces
  // older evidence instead of conflicting with it.
  const newestSessionBySkill = new Map<string, string>();
  for (const row of rows) {
    // rows arrive newest-first; first session seen per skill is the newest.
    if (!newestSessionBySkill.has(row.graphSkillId)) {
      newestSessionBySkill.set(row.graphSkillId, row.sessionId);
    }
  }
  const outcomes = new Map<string, { correct: boolean; incorrect: boolean }>();
  for (const row of rows) {
    if (wantedSubject !== null) {
      const rowSubject = canonicalSubjectKey(row.subject) ?? row.subject;
      if (rowSubject !== wantedSubject) continue;
    }
    if (newestSessionBySkill.get(row.graphSkillId) !== row.sessionId) continue;
    const o = outcomes.get(row.graphSkillId) ?? { correct: false, incorrect: false };
    if (row.outcome === "correct") o.correct = true;
    if (row.outcome === "incorrect") o.incorrect = true;
    outcomes.set(row.graphSkillId, o);
  }
  const out = new Map<string, PrerequisiteEvidenceStatus>();
  for (const [skillId, o] of outcomes) {
    if (o.correct && o.incorrect) out.set(skillId, "conflicting");
    else if (o.incorrect) out.set(skillId, "gap");
    else if (o.correct) out.set(skillId, "met");
    // skips alone: no entry — "unknown" is the absence, never recorded as a gap.
  }
  return out;
}

/** DB loader: the learner's baseline skill evidence for one subject. */
export async function loadBaselinePrerequisiteEvidence(
  db: any,
  args: { learnerId: string; subject: string | null },
): Promise<Map<string, PrerequisiteEvidenceStatus>> {
  const rows = (await db
    .select({
      graphSkillId: baselineSkillEvidence.graphSkillId,
      subject: baselineSkillEvidence.subject,
      outcome: baselineSkillEvidence.outcome,
      sessionId: baselineSkillEvidence.sessionId,
      createdAt: baselineSkillEvidence.createdAt,
    })
    .from(baselineSkillEvidence)
    .where(and(eq(baselineSkillEvidence.learnerId, args.learnerId)))
    .orderBy(desc(baselineSkillEvidence.createdAt))
    .limit(500)) as BaselineEvidenceRow[];
  return classifyBaselineSkillEvidence(rows, args.subject);
}
