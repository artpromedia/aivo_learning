/**
 * Learner recognition (design handoff D6).
 *
 *   GET /api/family/learners/:learnerId/recognition
 *       -> { learnerId, wins: [{ kind, evidenceKey, at }], quietMode }
 *
 * Every win here is a real row. There is no heuristic, no "you are on a roll"
 * inference and no counter that goes down: a win exists because a
 * `learner_badges` or `learner_milestones` row exists, and its `evidenceKey`
 * names that row's source so a surface can say what actually happened rather
 * than paraphrasing it.
 *
 * Two deliberate exclusions:
 *
 *   STREAKS ARE NOT WINS. learner_streaks stays a private datum. A streak is
 *   the one number in this system that can go DOWN, and a learner who was ill
 *   for a week must not open this page and be told what they lost. The adult
 *   rewards read (GET /api/family/learners/:id/rewards) still serves it.
 *
 *   UNMAPPED ROWS ARE DROPPED. A badge key or milestone type this file does
 *   not know is skipped rather than guessed into a kind. Naming a win wrongly
 *   is worse than not showing it, and the mapping below is the whole
 *   vocabulary: adding a new badge means adding a line here.
 *
 * The read union (parent-owner, learner-self, PLATFORM_ADMIN, accepted
 * care-team link) applies, exactly like the rewards read this sits beside.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { avatarInventory, learnerAccessibilityPrefs, learnerBadges, learnerKnowledgeCards, learnerMilestones, learnerRecognitionGrants, learnerRecognitionStamps } from "@aivo/db";
import { KnowledgeCollectionSchema, StampDtoSchema } from "@aivo/tutor-surface-protocol";
import {
  authenticateRequest,
  resolveLearnerRowId,
  verifyLearnerAccess,
  type AuthUser,
} from "../auth.js";
import { PROGRESS_READ, sendLearnerReadDenied, type LearnerReadDecision } from "../lib/learner-read-access.js";
import { getLearnersByLearnerIdRecognitionSchema } from "./schemas.js";

/** The closed set of things a win can be about. */
export const RECOGNITION_KINDS = [
  "effort",
  "revision",
  "self_advocacy",
  "support_use",
  "persistence",
  "independence",
  "mastery",
  "personal_goal",
] as const;
export type RecognitionKind = (typeof RECOGNITION_KINDS)[number];

export interface RecognitionWin {
  kind: RecognitionKind;
  /** Closed key naming the row this win came from. Never prose. */
  evidenceKey: string;
  /** ISO timestamp of the underlying row. */
  at: string | null;
}

/**
 * learner_badges.badge_key -> win. The keys are the ones
 * learning-svc completion-rollup actually writes (badgesEarnedNow).
 *
 *   first_lesson  the learner finished a whole lesson, start to finish
 *   lessons_10    ten finished lessons, which is showing up again and again
 *   lessons_25    the same, further along
 *
 * streak_3 / streak_7 are intentionally absent: see the streak note above.
 */
export const BADGE_WIN_MAP: Readonly<Record<string, { kind: RecognitionKind; evidenceKey: string }>> =
  {
    first_lesson: { kind: "mastery", evidenceKey: "badge_first_lesson" },
    lessons_10: { kind: "persistence", evidenceKey: "badge_lessons_10" },
    lessons_25: { kind: "persistence", evidenceKey: "badge_lessons_25" },
  };

/** Badge keys that exist but are deliberately never surfaced as a win. */
export const EXCLUDED_BADGE_KEYS: readonly string[] = ["streak_3", "streak_7"];

/**
 * learner_milestones.type -> win. "lesson_completed" is what learning-svc
 * writes today; "lesson" is the older shape the demo seed still uses, and
 * both mean the same real event, so both map to the same evidence key.
 */
export const MILESTONE_WIN_MAP: Readonly<
  Record<string, { kind: RecognitionKind; evidenceKey: string }>
> = {
  lesson_completed: { kind: "effort", evidenceKey: "milestone_lesson_completed" },
  lesson: { kind: "effort", evidenceKey: "milestone_lesson_completed" },
};

/** How many milestone rows are considered. The newest are the ones shown. */
const MILESTONE_LIMIT = 50;

/**
 * Read gate for this learner-scoped surface. verifyLearnerAccess is the
 * shared read union and stays the first authority, but it recognises the
 * learner themself only by `sub === learnerId` or the signed learnerId claim.
 * A token minted with `sub` = the learner's users.id and no claim is the same
 * learner and is not covered, so the row id is resolved as a second pass.
 * That widens the union for nobody: it only ever admits the learner whose own
 * row the token resolves to.
 */
export async function canReadLearnerRecognition(
  db: any,
  claims: AuthUser,
  learnerId: string,
): Promise<LearnerReadDecision> {
  const decision = await verifyLearnerAccess(db, claims, learnerId, PROGRESS_READ);
  if (decision.allow || claims.role !== "LEARNER") return decision;
  const self = await resolveLearnerRowId(db, claims);
  return self && self === learnerId ? { allow: true, via: "self" } : decision;
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.length > 0) return value;
  return null;
}

/**
 * The learner's stored quiet-celebration preference. The canonical
 * `AccessibilityProfile` blob lives in learner_accessibility_prefs (written
 * through assessment-svc); this service reads the same row. A learner who has
 * never set a preference has no row, and the contract default is false.
 */
async function readQuietMode(db: any, learnerId: string): Promise<boolean> {
  try {
    const [row] = await db
      .select({ prefs: learnerAccessibilityPrefs.prefs })
      .from(learnerAccessibilityPrefs)
      .where(eq(learnerAccessibilityPrefs.learnerId, learnerId))
      .limit(1);
    const prefs = row?.prefs;
    if (prefs && typeof prefs === "object" && "quietCelebration" in prefs) {
      return (prefs as { quietCelebration?: unknown }).quietCelebration === true;
    }
  } catch {
    /* no stored preference readable: fall through to the contract default */
  }
  return false;
}

export function stampDto(row: typeof learnerRecognitionStamps.$inferSelect) {
  return StampDtoSchema.parse({
    stampId: row.id, completionId: row.completionId, preset: row.preset,
    senderRole: row.senderRole, createdAt: row.createdAt.toISOString(),
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readCollection(db: any, learnerId: string, tenantId?: string | null) {
  const validTenantId = typeof tenantId === "string" && UUID_RE.test(tenantId) ? tenantId : null;
  const cards = await db
    .select()
    .from(learnerKnowledgeCards)
    .where(
      validTenantId
        ? and(eq(learnerKnowledgeCards.learnerId, learnerId), eq(learnerKnowledgeCards.tenantId, validTenantId))
        : eq(learnerKnowledgeCards.learnerId, learnerId),
    )
    .orderBy(desc(learnerKnowledgeCards.earnedAt));
  const inventory = await db
    .select()
    .from(avatarInventory)
    .where(and(eq(avatarInventory.learnerId, learnerId), eq(avatarInventory.acquisitionSource, "recognition_tier")))
    .orderBy(desc(avatarInventory.purchasedAt));
  const allGrants = await db
    .select()
    .from(learnerRecognitionGrants)
    .where(
      validTenantId
        ? and(eq(learnerRecognitionGrants.learnerId, learnerId), eq(learnerRecognitionGrants.tenantId, validTenantId))
        : eq(learnerRecognitionGrants.learnerId, learnerId),
    )
    .orderBy(desc(learnerRecognitionGrants.grantedAt));
  const stamps = await db
    .select()
    .from(learnerRecognitionStamps)
    .where(
      validTenantId
        ? and(eq(learnerRecognitionStamps.learnerId, learnerId), eq(learnerRecognitionStamps.tenantId, validTenantId))
        : eq(learnerRecognitionStamps.learnerId, learnerId),
    )
    .orderBy(desc(learnerRecognitionStamps.createdAt));

  // G3: Exclude retracted recognition grants (and knowledge cards / stamps tied to retracted completions)
  // while keeping committed rows intact for auditability.
  const retractedCompletionIds = new Set<string>(
    (allGrants as Array<{ completionId: string; retractedAt?: Date | string | null }>)
      .filter((g) => g.retractedAt != null)
      .map((g) => g.completionId),
  );
  const grants = (allGrants as Array<typeof learnerRecognitionGrants.$inferSelect>).filter((g) => g.retractedAt == null);
  const activeCards = (cards as Array<typeof learnerKnowledgeCards.$inferSelect>).filter(
    (c) => !retractedCompletionIds.has(c.completionId),
  );
  const activeStamps = (stamps as Array<typeof learnerRecognitionStamps.$inferSelect>).filter(
    (st) => !retractedCompletionIds.has(st.completionId),
  );

  const acquisitionTimes = new Map<string, string>(
    inventory
      .filter((item: any) => item.acquisitionCompletionId && !retractedCompletionIds.has(item.acquisitionCompletionId))
      .map((item: any) => [item.acquisitionCompletionId, item.purchasedAt.toISOString()]),
  );
  return KnowledgeCollectionSchema.parse({
    cards: activeCards.map((card) => ({
      cardId: card.cardId,
      catalogVersion: card.catalogVersion,
      completionId: card.completionId,
      earnedAt: card.earnedAt.toISOString(),
    })),
    avatarUnlocks: grants.flatMap((grant) => {
      const acquiredAt = acquisitionTimes.get(grant.completionId);
      return acquiredAt
        ? grant.avatarUnlockIds.map((unlockId) => ({ unlockId, completionId: grant.completionId, acquiredAt }))
        : [];
    }),
    stamps: activeStamps.map(stampDto),
  });
}

export async function registerRecognitionRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get(
    "/api/family/learners/:learnerId/recognition",
    { schema: getLearnersByLearnerIdRecognitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.params as { learnerId: string };
      const readDecision = await canReadLearnerRecognition(db, claims, learnerId);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const badges = await db
        .select({ badgeKey: learnerBadges.badgeKey, earnedAt: learnerBadges.earnedAt })
        .from(learnerBadges)
        .where(eq(learnerBadges.learnerId, learnerId))
        .orderBy(desc(learnerBadges.earnedAt));
      const milestones = await db
        .select({ type: learnerMilestones.type, createdAt: learnerMilestones.createdAt })
        .from(learnerMilestones)
        .where(eq(learnerMilestones.learnerId, learnerId))
        .orderBy(desc(learnerMilestones.createdAt))
        .limit(MILESTONE_LIMIT);

      const wins: RecognitionWin[] = [];
      for (const b of badges as Array<{ badgeKey: string; earnedAt: unknown }>) {
        const mapped = BADGE_WIN_MAP[b.badgeKey];
        if (!mapped) continue;
        wins.push({ kind: mapped.kind, evidenceKey: mapped.evidenceKey, at: toIso(b.earnedAt) });
      }
      for (const m of milestones as Array<{ type: string; createdAt: unknown }>) {
        const mapped = MILESTONE_WIN_MAP[m.type];
        if (!mapped) continue;
        wins.push({ kind: mapped.kind, evidenceKey: mapped.evidenceKey, at: toIso(m.createdAt) });
      }
      // Newest first. Rows with no readable timestamp sort last rather than
      // being given one.
      wins.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));

      return {
        learnerId,
        wins,
        quietMode: await readQuietMode(db, learnerId),
        collection: await readCollection(db, learnerId, claims.tenantId ?? null),
      };
    },
  );
}
