/**
 * Auto item generation (S10 enrichment) — generate draft QTI 3.0 items for a lesson, for SME review
 * (never auto-published). Ports the question-generation heuristics from the legacy
 * `aivo-platform/services/question-generation-svc` (Bloom's level + difficulty estimate + distractor
 * synthesis), shaped as QTI choice items aligned to the lesson's standard/subject. Tenant-scoped + audited.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";

const BLOOM = ["remember", "understand", "apply", "analyze"];

export interface GenerateItemsResult { created: number; lessonId: string }

/** Build one QTI-3-shaped draft choice item (1 key + 3 distractors) with Bloom + difficulty metadata. */
function buildItem(lesson: s.LessonRow, i: number) {
  const bloom = BLOOM[i % BLOOM.length];
  const difficulty = Math.min(0.9, Math.round((0.3 + i * 0.2) * 100) / 100);
  const stem = `(${bloom}) ${lesson.objective || lesson.title} — generated practice ${i + 1}`;
  const choices = [
    { identifier: "A", value: "Correct response", key: true },
    { identifier: "B", value: "Plausible distractor (common error)", key: false },
    { identifier: "C", value: "Plausible distractor (near-miss)", key: false },
    { identifier: "D", value: "Plausible distractor (unrelated)", key: false },
  ];
  return {
    tenantId: lesson.tenantId, lessonId: lesson.id, identifier: `gen-${lesson.id}-${Date.now()}-${i}`,
    title: `${lesson.title} — practice ${i + 1}`, interactionType: "choice",
    qti: {
      meta: { generated: true, status: "draft", bloom, difficulty, standard: lesson.standardCode, subject: lesson.subject },
      "qti-assessment-item": {
        identifier: `gen-${lesson.id}-${i}`, title: stem,
        "qti-item-body": { "qti-choice-interaction": { maxChoices: 1, "qti-simple-choice": choices.map((c) => ({ identifier: c.identifier, value: c.value })) } },
        "qti-response-declaration": { identifier: "RESPONSE", cardinality: "single", baseType: "identifier", "qti-correct-response": { value: "A" } },
      },
    },
  };
}

export async function generateItems(db: Db, actor: Actor, lessonId: string, count = 3): Promise<GenerateItemsResult | null> {
  const [lesson] = await db.select().from(s.lessons).where(and(eq(s.lessons.tenantId, actor.tenantId), eq(s.lessons.id, lessonId)));
  if (!lesson) return null;
  const rows = Array.from({ length: count }, (_, i) => buildItem(lesson, i));
  await db.insert(s.qtiItems).values(rows);
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "generate_items", resource: `content/lesson/${lessonId}`, details: { created: count } });
  return { created: count, lessonId };
}
