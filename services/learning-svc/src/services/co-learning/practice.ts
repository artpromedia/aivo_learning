/**
 * Co-learning → lesson evidence (E1). The lesson-shell answer route asks this
 * module, inside its answer transaction, whether an adult made the CURRENT
 * attempt guided practice:
 *
 *   - an adult is actively coaching this lesson session (status `active`), or
 *   - recorded help on this item assisted, exposed or could not be confirmed
 *     (`co_learning_events.item_effect` for the item's root id), in ANY
 *     co-learning record for the session — a later hand-back, end or a
 *     disabled feature never re-credits that item as independent.
 *
 * Read-aloud (access support) and a fresh item after hand-back stay eligible
 * for independent evidence. One indexed query per answer (session + item).
 * Errors are NOT swallowed: inside the answer transaction a failed query has
 * already aborted the transaction, so "assume independent" would be a lie;
 * the answer fails and the client retries with the same attempt key.
 */
import { sql } from "drizzle-orm";
import {
  coLearningPracticeFor,
  maxItemEffect,
  type CoLearningItemEffect,
  type CoLearningStatus,
} from "@aivo/aivo-intelligence-contracts";
import { itemRootOf } from "./cues.js";

export interface CoLearningItemFacts {
  status: CoLearningStatus | null;
  itemEffect: CoLearningItemEffect;
}

const EFFECTS: readonly CoLearningItemEffect[] = ["none", "access_support", "assisted", "unconfirmed", "exposed"];

export async function coLearningItemFacts(db: any, lessonSessionId: string, stepId: string): Promise<CoLearningItemFacts> {
  const root = itemRootOf(stepId);
  const result = await db.execute(sql`
    SELECT
      (SELECT s.status FROM co_learning_sessions s
        WHERE s.lesson_session_id = ${lessonSessionId}
          AND s.status IN ('active','handed_back','paused')
        ORDER BY s.created_at DESC LIMIT 1) AS live_status,
      (SELECT array_agg(DISTINCT e.item_effect) FROM co_learning_events e
        WHERE e.lesson_session_id = ${lessonSessionId} AND e.item_root_id = ${root}) AS effects
  `);
  const row = (Array.isArray(result) ? result[0] : result.rows?.[0]) ?? {};
  const raw = row.effects;
  const effects: string[] = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.replace(/^\{|\}$/g, "").split(",").filter(Boolean)
      : [];
  let itemEffect: CoLearningItemEffect = "none";
  for (const e of effects) if ((EFFECTS as readonly string[]).includes(e)) itemEffect = maxItemEffect(itemEffect, e as CoLearningItemEffect);
  return { status: (row.live_status as CoLearningStatus | null) ?? null, itemEffect };
}

/** The guided-practice classification the answer route applies (null = no adult effect). */
export async function coLearningPracticeForStep(
  db: any,
  lessonSessionId: string,
  stepId: string,
): Promise<{ mode: "guided"; reason: "adult_co_learning" } | null> {
  const facts = await coLearningItemFacts(db, lessonSessionId, stepId);
  if (facts.status === null && facts.itemEffect === "none") return null;
  const decision = coLearningPracticeFor(facts);
  return decision.independentEligible ? null : { mode: "guided", reason: "adult_co_learning" };
}
