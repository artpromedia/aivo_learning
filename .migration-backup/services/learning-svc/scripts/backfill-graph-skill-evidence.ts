/**
 * BX01 one-off backfill: remap historical mastery evidence recorded under
 * template DISPLAY skill codes ("ELA.3.R.7") onto the template's declared
 * skill-graph ids, so the sequencer walk, progress-to-grade-level and the
 * upward delivery-level rule can read pre-BX01 history.
 *
 *   DATABASE_URL=… pnpm --filter @aivo/learning-svc exec tsx scripts/backfill-graph-skill-evidence.ts
 *   …                                                 --apply   # actually write
 *
 * Dry-run (the default) only logs what WOULD change, with counts per
 * (display code → graph id). Covered stores:
 *   - adaptive_mastery_evidence.skill_id   (progress-to-grade-level reads it)
 *   - lesson_sessions.mastery_after keys   (sequencer mastered/recent evidence)
 * Rows whose skill id matches no registered template's skillCode are left
 * untouched; practice_only templates (homework frames) are never remapped —
 * their display rows are intentionally not graph evidence.
 */
import { createDb, adaptiveMasteryEvidence, lessonSessions } from "@aivo/db";
import { eq, inArray } from "drizzle-orm";
import { getAllTemplates } from "@aivo/lesson-shell";
import { normalizeSkillCode } from "@aivo/pedagogy";

const APPLY = process.argv.includes("--apply");

function buildRemap(): Map<string, string> {
  const remap = new Map<string, string>();
  for (const t of getAllTemplates()) {
    if (t.evidenceRole === "practice_only") continue;
    const primary = t.graphSkillIds?.[0];
    if (!primary) continue;
    // Both the exact stored code and its normalized form ("3.NF.A.2 — …"
    // variants) map to the template's primary graph skill.
    remap.set(t.skillCode, primary);
    remap.set(normalizeSkillCode(t.skillCode), primary);
    remap.set(t.lesson.skillCode, primary);
  }
  // A graph id must never remap to a different graph id (identity wins).
  for (const key of [...remap.keys()]) {
    if ([...remap.values()].includes(key)) remap.delete(key);
  }
  return remap;
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const db = createDb(url);
  const remap = buildRemap();
  console.log(`${APPLY ? "APPLY" : "DRY-RUN"}: ${remap.size} display-code keys remappable`);

  // ---- adaptive_mastery_evidence.skill_id -------------------------------
  const displayCodes = [...remap.keys()];
  const evidenceRows = await db
    .select({ id: adaptiveMasteryEvidence.id, skillId: adaptiveMasteryEvidence.skillId })
    .from(adaptiveMasteryEvidence)
    .where(inArray(adaptiveMasteryEvidence.skillId, displayCodes));
  const evidenceByTarget = new Map<string, string[]>();
  for (const row of evidenceRows) {
    const to = remap.get(row.skillId);
    if (!to) continue;
    const ids = evidenceByTarget.get(`${row.skillId} -> ${to}`) ?? [];
    ids.push(row.id);
    evidenceByTarget.set(`${row.skillId} -> ${to}`, ids);
  }
  for (const [move, ids] of evidenceByTarget) {
    console.log(`adaptive_mastery_evidence: ${move} (${ids.length} rows)`);
    if (APPLY) {
      const to = move.split(" -> ")[1]!;
      await db
        .update(adaptiveMasteryEvidence)
        .set({ skillId: to })
        .where(inArray(adaptiveMasteryEvidence.id, ids));
    }
  }
  console.log(`adaptive_mastery_evidence: ${evidenceRows.length} rows matched`);

  // ---- lesson_sessions.mastery_after keys -------------------------------
  const sessions = await db
    .select({ id: lessonSessions.id, masteryAfter: lessonSessions.masteryAfter })
    .from(lessonSessions);
  let sessionsTouched = 0;
  for (const s of sessions) {
    const after = (s.masteryAfter ?? null) as Record<string, number> | null;
    if (!after) continue;
    let changed = false;
    const next: Record<string, number> = {};
    for (const [key, value] of Object.entries(after)) {
      const to = remap.get(key);
      if (to && !(to in after)) {
        next[to] = value;
        changed = true;
      } else {
        next[key] = value;
      }
    }
    if (!changed) continue;
    sessionsTouched += 1;
    if (APPLY) {
      await db.update(lessonSessions).set({ masteryAfter: next }).where(eq(lessonSessions.id, s.id));
    }
  }
  console.log(`lesson_sessions.mastery_after: ${sessionsTouched} sessions ${APPLY ? "updated" : "would update"}`);
  if (!APPLY) console.log("dry-run complete; re-run with --apply to write");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
