import { and, eq, isNotNull } from "drizzle-orm";
import { canonicalizeSubject } from "@aivo/aivo-intelligence-contracts";
import type { LearnerSkillProgress } from "@/lib/lesson-shell/skill-progress";
import type { Db } from "../../db/client";
import { webRetentionChecks as checks } from "../../db/schema";
import { normalizeTodaySkillToken } from "./today-skill-token";

export async function reviewedSkills(
  db: Db,
  scope: { tenantId: string; learnerId: string; tutorSlug: string; sessionId?: string; subject?: string },
): Promise<LearnerSkillProgress[]> {
  const rows = await db.selectDistinct({ skillCode: checks.skillCode, subject: checks.subject })
    .from(checks)
    .where(and(
      eq(checks.tenantId, scope.tenantId), eq(checks.learnerId, scope.learnerId), eq(checks.tutorSlug, scope.tutorSlug),
      scope.sessionId ? eq(checks.sessionId, scope.sessionId) : undefined,
      scope.subject ? eq(checks.subject, scope.subject) : undefined,
      isNotNull(checks.respondedAt), isNotNull(checks.outcome),
    ))
    .orderBy(checks.subject, checks.skillCode);
  const skills = new Map<string, LearnerSkillProgress>();
  for (const row of rows) {
    const subject = canonicalizeSubject(row.subject);
    const skillId = normalizeTodaySkillToken(row.skillCode);
    if (subject && skillId) skills.set(JSON.stringify([subject, skillId]), { subject, skillId, label: null, state: "reviewed" });
  }
  return [...skills.values()];
}
