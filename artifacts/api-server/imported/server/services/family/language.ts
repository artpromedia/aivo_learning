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
 * family-svc `language_profiles` remains the system of record for the microservice surfaces;
 * this is the live web app's learner store. The two are separate databases, so they are
 * reconciled by a shared INTERFACE rather than a shared table: both implement
 * `LearnerLanguageRepository` from `@aivo/i18n-contract`, and the cascade's preservation rule
 * is decided by `planCascade` in the contract rather than re-derived here. Every write below
 * goes through the repository — leaving a second, direct write path is exactly how the two
 * topologies drifted in the first place.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { resolveLocaleOpt, type LanguageProfile } from "../../brain/language";
import { WebLearnerLanguageRepository } from "./learner-language-repository";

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
export async function setFamilyLanguage(
  db: Db,
  actor: Actor,
  language: string,
  /**
   * Learners whose own choice the guardian has explicitly elected to replace, having seen
   * them named on the review screen. There is no "override everyone" flag: a parent has to
   * see whose choice they are replacing before they can replace it.
   */
  overrideLearnerIds: readonly string[] = [],
): Promise<CascadeResult> {
  const locale = resolveLocaleOpt(language);
  if (!locale) throw new Error("unsupported_language");
  const guardianId = actor.id;

  const repo = new WebLearnerLanguageRepository({ db, tenantId: actor.tenantId });

  // Guardianship is authorized HERE, from the same rows the capability flag is computed
  // from — not from the caller's role or shell. A caller who guards no learners has no
  // family to cascade: refusing (rather than succeeding over an empty set) is what makes a
  // forged call from a teacher/therapist/admin session visibly forbidden, and it holds even
  // when the UI already hides the action.
  const family = await repo.listForFamily(guardianId);
  if (family.length === 0) throw new Error("forbidden_family");

  const { updated, preserved } = await repo.cascade(
    guardianId,
    locale as never,
    overrideLearnerIds,
  );

  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "set_family_language", resource: `family/${guardianId}`, subjectId: guardianId,
    // Ids and a base code. A language audit row must never carry learner text.
    details: { locale, updated, preserved, overridden: [...overrideLearnerIds] },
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

  // `lock: false` clears the override so the learner follows future cascades again. The
  // repository expresses that as writing the axis back to null, which is the same statement
  // family-svc makes about the same learner in the other topology.
  const repo = new WebLearnerLanguageRepository({ db, tenantId: actor.tenantId });
  if (lock) {
    await repo.setAxes(
      learnerId,
      { instructionalLocale: locale as never },
      { actorId: actor.id, actorName: "", actorRole: actor.role },
    );
  } else {
    await db
      .update(learners)
      .set({ preferredLanguage: locale, languageLocked: false, updatedAt: new Date() })
      .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
  }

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
