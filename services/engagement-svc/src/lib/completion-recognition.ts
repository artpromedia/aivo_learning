import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { avatarInventory, avatarItems, learnerKnowledgeCards, learnerRecognitionGrants, xpEvents } from "@aivo/db";
import type { Database } from "@aivo/db";
import type { RecognitionGrant } from "@aivo/tutor-surface-protocol";
import type { LessonCompletedEvent } from "../routes/internal-engagement.js";

const card = (cardId: string, canonicalId: string, authoredId: string, assetId: string) => ({
  cardId, skillIds: [canonicalId, authoredId],
  titleKey: `learner.recognition.cards.${cardId}.title`, bodyKey: `learner.recognition.cards.${cardId}.body`, assetId,
});

// Canonical ids: skill-graphs/data/catalogue.generated.json; aliases: content-pack authored seeds.
export const RECOGNITION_CATALOG_V1 = {
  version: "recognition-catalog@1",
  cards: [
    card("unit-fractions", "ccss.math.3.nf.a.1", "ccss-math.3.NF.A.1", "icon-explorer"),
    card("equal-groups", "ccss.math.3.oa.a.1", "ccss-math.3.OA.A.1", "icon-explorer"),
    card("fraction-sums", "ccss.math.4.nf.b.3", "ccss-math.4.NF.B.3", "icon-explorer"),
    card("place-value", "ccss.math.5.nbt.a.1", "ccss-math.5.NBT.A.1", "icon-explorer"),
    card("central-idea", "ccss.ela.6.ri.2", "ccss-ela.6.RI.2", "icon-scholar"),
    card("claim-evidence", "ccss.ela.6.ri.8", "ccss-ela.6.RI.8", "icon-scholar"),
    card("narrator-voice", "ccss.ela.6.rl.6", "ccss-ela.6.RL.6", "icon-scholar"),
    card("context-clues", "ccss.ela.7.l.4a", "ccss-ela.7.L.4a", "icon-scholar"),
  ],
  avatarTiers: [
    { unlockId: "explorer-hat", effortStarThreshold: 3, avatarItemName: "Explorer Hat" },
    { unlockId: "rainbow-headband", effortStarThreshold: 9, avatarItemName: "Rainbow Headband" },
    { unlockId: "star-crown", effortStarThreshold: 18, avatarItemName: "Star Crown" },
  ],
} as const;

type RecognitionDb = Pick<Database, "select" | "insert" | "update" | "delete">;
type Scope = { tenantId: string; learnerId: string; completionId: string };
const grantScope = (scope: Scope) => and(
  eq(learnerRecognitionGrants.tenantId, scope.tenantId),
  eq(learnerRecognitionGrants.learnerId, scope.learnerId),
  eq(learnerRecognitionGrants.completionId, scope.completionId),
  isNull(learnerRecognitionGrants.retractedAt),
);

export function completionEffortStars(eligible: boolean, independentCorrect: number, supportedSteps: number): number {
  return eligible ? 1 + Number(independentCorrect + supportedSteps >= 3) + Number(independentCorrect >= 1) : 0;
}

export async function readRecognitionGrant(
  db: Pick<Database, "select">,
  scope: Scope,
  sessionId?: string,
): Promise<RecognitionGrant | null> {
  const [row] = await db.select({ grant: learnerRecognitionGrants, xpAwarded: xpEvents.xpAmount })
    .from(learnerRecognitionGrants).leftJoin(xpEvents, eq(learnerRecognitionGrants.xpEventId, xpEvents.id))
    .where(and(grantScope(scope), sessionId ? eq(learnerRecognitionGrants.sessionId, sessionId) : undefined)).limit(1);
  if (!row) return null;
  return {
    completionId: row.grant.completionId, grantedAt: row.grant.grantedAt.toISOString(), effortStars: row.grant.effortStars,
    ...(row.xpAwarded === null ? {} : { xpAwarded: row.xpAwarded }),
    earnedCardIds: row.grant.earnedCardIds, avatarUnlockIds: row.grant.avatarUnlockIds,
  };
}

export async function unlockKnowledgeCards(
  db: Pick<Database, "insert">,
  scope: Scope,
  skillIds: readonly string[],
): Promise<string[]> {
  const earned: string[] = [];
  for (const entry of RECOGNITION_CATALOG_V1.cards) {
    const skillId = entry.skillIds.find((id) => skillIds.includes(id));
    if (!skillId) continue;
    const inserted = await db.insert(learnerKnowledgeCards).values({
      ...scope, cardId: entry.cardId, catalogVersion: RECOGNITION_CATALOG_V1.version, skillId,
    }).onConflictDoNothing({ target: [learnerKnowledgeCards.learnerId, learnerKnowledgeCards.cardId] }).returning({ id: learnerKnowledgeCards.id });
    if (inserted.length) earned.push(entry.cardId);
  }
  return earned;
}

/** Caller holds the learner row lock and the XP claim in the same transaction. */
export async function grantCompletionRecognition(db: RecognitionDb, event: LessonCompletedEvent, xpEventId: string): Promise<RecognitionGrant | null> {
  if (!event.completionId) return null;
  const scope = { tenantId: event.tenantId, learnerId: event.learnerId, completionId: event.completionId };
  const effortStars = completionEffortStars(true, event.independentCorrect ?? 0, event.supportedSteps ?? 0);
  const newlyMastered =
    (event.evidenceOutcome ? event.evidenceOutcome === "mastered" : event.masteryStatus === "mastered") &&
    event.servedRole !== "bridge" &&
    event.servedRole !== "unbound" &&
    event.servedRole !== "open_topic" &&
    (event.independentCorrect ?? 0) > 0;
  const candidateCardSkills = event.targetSkillIds ?? event.graphSkillIds ?? [];
  const earnedCardIds = newlyMastered ? await unlockKnowledgeCards(db, scope, candidateCardSkills) : [];
  const [previous] = await db.select({ stars: sql<number>`COALESCE(SUM(${learnerRecognitionGrants.effortStars}), 0)::int` })
    .from(learnerRecognitionGrants)
    .where(
      and(
        eq(learnerRecognitionGrants.tenantId, scope.tenantId),
        eq(learnerRecognitionGrants.learnerId, scope.learnerId),
        isNull(learnerRecognitionGrants.retractedAt),
      ),
    );
  const cumulativeStars = Number(previous?.stars ?? 0) + effortStars;
  const avatarUnlockIds: string[] = [];
  for (const tier of RECOGNITION_CATALOG_V1.avatarTiers) {
    if (cumulativeStars < tier.effortStarThreshold) continue;
    const [item] = await db.select({ id: avatarItems.id }).from(avatarItems)
      .where(eq(avatarItems.name, tier.avatarItemName)).orderBy(asc(avatarItems.createdAt), asc(avatarItems.id)).limit(1);
    if (!item) continue;
    const owned = await db.insert(avatarInventory).values({
      learnerId: scope.learnerId, itemId: item.id, acquisitionSource: "recognition_tier", acquisitionCompletionId: scope.completionId,
    }).onConflictDoNothing({ target: [avatarInventory.learnerId, avatarInventory.itemId] }).returning({ id: avatarInventory.id });
    if (owned.length) avatarUnlockIds.push(tier.unlockId);
  }
  await db.insert(learnerRecognitionGrants).values({
    ...scope,
    sessionId: event.sessionId,
    catalogVersion: RECOGNITION_CATALOG_V1.version,
    effortStars,
    xpEventId,
    earnedCardIds,
    avatarUnlockIds,
    evidenceOutcome: event.evidenceOutcome ?? null,
    objectiveId: event.objectiveId ?? null,
    policyVersion: event.policyVersion ?? null,
  });
  return readRecognitionGrant(db, scope, event.sessionId);
}

/**
 * G3: Auditable recognition retraction for F1 evidence corrections.
 * Stamps `retractedAt`, `retractedReason`, and `retractedByIncidentId` on
 * affected grants without silently deleting committed historical rows.
 */
export async function retractRecognitionGrants(
  db: RecognitionDb,
  input: {
    tenantId: string;
    learnerId: string;
    completionIds: readonly string[];
    incidentId: string;
    reason: string;
    now?: Date;
  },
): Promise<{ retractedCount: number; alreadyRetractedCount: number }> {
  if (input.completionIds.length === 0) return { retractedCount: 0, alreadyRetractedCount: 0 };
  const now = input.now ?? new Date();
  let retractedCount = 0;
  let alreadyRetractedCount = 0;
  for (const completionId of input.completionIds) {
    const [existing] = await db
      .select({ id: learnerRecognitionGrants.id, retractedAt: learnerRecognitionGrants.retractedAt })
      .from(learnerRecognitionGrants)
      .where(
        and(
          eq(learnerRecognitionGrants.tenantId, input.tenantId),
          eq(learnerRecognitionGrants.learnerId, input.learnerId),
          eq(learnerRecognitionGrants.completionId, completionId),
        ),
      )
      .limit(1);
    if (!existing) continue;
    if (existing.retractedAt !== null) {
      alreadyRetractedCount += 1;
      continue;
    }
    await db
      .update(learnerRecognitionGrants)
      .set({
        retractedAt: now,
        retractionReason: `${input.incidentId}: ${input.reason}`.slice(0, 500),
      })
      .where(eq(learnerRecognitionGrants.id, existing.id));
    await db
      .delete(learnerKnowledgeCards)
      .where(
        and(
          eq(learnerKnowledgeCards.tenantId, input.tenantId),
          eq(learnerKnowledgeCards.learnerId, input.learnerId),
          eq(learnerKnowledgeCards.completionId, completionId),
        ),
      );
    await db
      .delete(avatarInventory)
      .where(
        and(
          eq(avatarInventory.learnerId, input.learnerId),
          eq(avatarInventory.acquisitionSource, "recognition_tier"),
          eq(avatarInventory.acquisitionCompletionId, completionId),
        ),
      );
    retractedCount += 1;
  }
  return { retractedCount, alreadyRetractedCount };
}
