/**
 * Family → learner language cascade (the write-path behind "a family chooses German").
 *
 * Language is stored on the LEARNER (`learners.preferred_language`) — apps/web's own
 * system of record for the live Stage, which the orchestrator reads at turn time. A
 * family choice cascades to every learner the guardian guards; a per-learner override
 * (`language_locked`) is preserved so a bilingual / immersion household can keep one
 * child in a different language. Values are resolved to a supported BCP-47 base code,
 * so "German" / "Deutsch" / "de-DE" all normalise to "de".
 *
 * Scope: a parent/caregiver cascades to THEIR OWN family (guardianId = actor.id); the
 * per-learner setter is guarded by assertCanReadLearner. Every write is audit-logged.
 *
 * (family-svc `language_profiles` remains the system of record for the microservice
 * surfaces, e.g. mobile; this is the live web app's learner store.)
 */
import { and, eq, arrayContains } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { resolveLocaleOpt, type LanguageProfile } from "../../brain/language";

export interface CascadeResult {
  locale: string;
  /** Learner ids whose language was updated (locked overrides are skipped). */
  updated: string[];
  /** Learner ids skipped because they carry a per-learner override. */
  preserved: string[];
}

/**
 * Apply a family-wide language to every learner the caller guards, EXCEPT learners
 * with a per-learner override. Returns which learners changed and which were preserved.
 */
export async function setFamilyLanguage(db: Db, actor: Actor, language: string): Promise<CascadeResult> {
  const locale = resolveLocaleOpt(language);
  if (!locale) throw new Error("unsupported_language");
  const guardianId = actor.id;

  const family = await db
    .select({ id: learners.id, locked: learners.languageLocked })
    .from(learners)
    .where(and(eq(learners.tenantId, actor.tenantId), arrayContains(learners.guardianIds, [guardianId])));

  const preserved = family.filter((l) => l.locked).map((l) => l.id);

  const updatedRows = await db
    .update(learners)
    .set({ preferredLanguage: locale, updatedAt: new Date() })
    .where(and(
      eq(learners.tenantId, actor.tenantId),
      arrayContains(learners.guardianIds, [guardianId]),
      eq(learners.languageLocked, false),
    ))
    .returning({ id: learners.id });
  const updated = updatedRows.map((r) => r.id);

  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "set_family_language", resource: `family/${guardianId}`, subjectId: guardianId,
    details: { locale, updated, preserved },
  });
  return { locale, updated, preserved };
}

/**
 * Set (and lock) a single learner's language — a per-learner override that a later
 * family cascade will NOT overwrite. Pass `lock: false` to clear the override and
 * let the learner follow future family cascades again.
 */
export async function setLearnerLanguage(
  db: Db, actor: Actor, learnerId: string, language: string, lock = true,
): Promise<{ locale: string }> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const locale = resolveLocaleOpt(language);
  if (!locale) throw new Error("unsupported_language");

  await db
    .update(learners)
    .set({ preferredLanguage: locale, languageLocked: lock, updatedAt: new Date() })
    .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));

  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "set_learner_language", resource: `learner/${learnerId}`, subjectId: learnerId,
    details: { locale, locked: lock },
  });
  return { locale };
}

/**
 * The learner's stored language as a LanguageProfile for the orchestrator. A plain
 * read (no audit) — called on the tutor hot path. Null when no language is set.
 */
export async function getLearnerLanguageProfile(
  db: Db, tenantId: string, learnerId: string,
): Promise<LanguageProfile | null> {
  const [row] = await db
    .select({ preferredLanguage: learners.preferredLanguage })
    .from(learners)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.id, learnerId)));
  if (!row?.preferredLanguage) return null;
  return { preferredInstructionLanguage: row.preferredLanguage };
}
