/**
 * Load the task-support@v1 content set into the domain item bank as
 * `in_review` rows authored by engineering. Idempotent on (item_key,
 * version). Every item must pass the authoring validator first; nothing is
 * marked approved here — approval is the existing four-eyes governance
 * route (POST /api/learning/domain-items/:id/approve) by a named reviewer.
 */
import { and, eq } from "drizzle-orm";
import { domainItems } from "@aivo/db";
import { validateTaskSupportItem } from "@aivo/lesson-shell";
import { TASK_SUPPORT_ITEMS } from "./index.js";

export const TASK_SUPPORT_AUTHOR = "engineering:task-support";

export async function seedTaskSupportItems(db: any): Promise<{ inserted: string[]; existing: string[] }> {
  const invalid = TASK_SUPPORT_ITEMS.map((item) => ({ item, issues: validateTaskSupportItem(item) })).filter((r) => r.issues.length > 0);
  if (invalid.length > 0) {
    throw new Error(`task-support content failed validation: ${invalid.map((r) => `${r.item.itemKey}: ${r.issues.map((i) => i.code).join(",")}`).join("; ")}`);
  }
  const inserted: string[] = [];
  const existing: string[] = [];
  for (const item of TASK_SUPPORT_ITEMS) {
    const [row] = await db
      .select({ id: domainItems.id })
      .from(domainItems)
      .where(and(eq(domainItems.itemKey, item.itemKey), eq(domainItems.version, item.version)))
      .limit(1);
    if (row) {
      existing.push(item.itemKey);
      continue;
    }
    await db.insert(domainItems).values({
      itemKey: item.itemKey,
      version: item.version,
      schema: item.schema,
      construct: item.construct,
      payload: item.payload,
      answerKey: item.answerKey,
      scoringMode: item.scoringMode,
      rubric: null,
      status: "in_review",
      authoredBy: TASK_SUPPORT_AUTHOR,
      reviewedBy: null,
    });
    inserted.push(item.itemKey);
  }
  return { inserted, existing };
}
