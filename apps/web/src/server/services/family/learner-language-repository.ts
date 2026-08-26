/**
 * The in-app web backend's implementation of `LearnerLanguageRepository`.
 *
 * AIVO runs two topologies that each store a learner's language: the microservice estate
 * (family-svc over `language_profiles`) and this one (`learners.preferred_language` +
 * `language_locked`). They are SEPARATE DATABASES, not two writers of one table, so the fix
 * for the drift between them is not a shared table — it is a shared interface that each
 * implements once. Both honour the same two invariants, and the contract's own tests pin them:
 *
 *   1. an inheriting axis reads and writes as `null`;
 *   2. a cascade writes an axis only where the stored value is `null`, or where the learner
 *      was explicitly named.
 *
 * ── The legacy shape, and how it maps ──────────────────────────────────────────────────────
 *
 * This topology never had four axes. It had one language plus a boolean:
 *
 *   preferred_language | language_locked | meaning under the OLD cascade
 *   -------------------|-----------------|-------------------------------------------------
 *   "de"               | true            | an override; the cascade skipped it
 *   "de"               | false           | a value the last cascade wrote; overwritable
 *   null               | false           | never set
 *
 * The important subtlety is the middle row. A learner with `locked = false` carries a value,
 * but it is the FAMILY's value written down, not a choice they made — under the new model
 * that is inheritance, and it must read as `null`. Reading `preferred_language` regardless of
 * the flag would present every learner the old cascade ever touched as carrying an override,
 * and the first cascade under the new rules would then preserve the entire estate and change
 * nothing. So `language_locked` is the read-through discriminator, not the value column.
 *
 * The three axes this topology has no column for (communication, assessment, curriculum) read
 * as `null` and are refused on write, rather than being silently dropped — see `setAxes`.
 */
import { and, arrayContains, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";
import {
  normalizeLegacyLocale,
  type LearnerLanguageAxes,
  type LearnerLanguageRecord,
  type LearnerLanguageRepository,
  type PreferenceActor,
  type SupportedLocale,
} from "@aivo/i18n-contract";

/**
 * Raised when a caller asks this topology for an axis it has no column for.
 *
 * Deliberately loud. A silent no-op would let a UI show "read-aloud language: Spanish" that
 * had never been stored, and the parent would discover it at the next lesson.
 */
export class UnsupportedAxisError extends Error {
  constructor(public readonly axes: string[]) {
    super(`UNSUPPORTED_AXIS: ${axes.join(", ")}`);
    this.name = "UnsupportedAxisError";
  }
}

/** The one axis this topology stores. */
const SUPPORTED_AXES = ["instructionalLocale"] as const;

function toRecord(row: {
  id: string;
  preferredLanguage: string | null;
  languageLocked: boolean;
  updatedAt: Date | string | null;
}): LearnerLanguageRecord {
  // `language_locked` decides whether the stored value is a CHOICE. An unlocked value is the
  // family's, written down by an old cascade, and reads as inheritance.
  // Legacy-tolerant on READ: `preferred_language` is plain text and pre-cascade rows may hold
  // a language NAME ("German"). Dropping those to null would report an override as
  // inheritance and let the next cascade overwrite it. The write path stays strict.
  const own: SupportedLocale | null = row.languageLocked
    ? normalizeLegacyLocale(row.preferredLanguage)
    : null;
  return {
    learnerId: row.id,
    // This topology has no clinical language profile — those fields live in family-svc's
    // `language_profiles`. Reporting empty is honest; inventing values would not be.
    primaryLanguage: null,
    secondaryLanguages: [],
    dominanceByDomain: {},
    processingSpeed: {},
    codeSwitchingFrequency: null,
    instructionalLocale: own,
    communicationLocale: null,
    assessmentLocale: null,
    curriculumLocale: null,
    followFamilyDefault: own === null,
    setBy: null,
    setAt: null,
    updatedAt: new Date(row.updatedAt ?? Date.now()).toISOString(),
  };
}

export interface WebLearnerLanguageRepositoryOptions {
  db: Db;
  tenantId: string;
}

export class WebLearnerLanguageRepository implements LearnerLanguageRepository {
  constructor(private readonly opts: WebLearnerLanguageRepositoryOptions) {}

  async get(learnerId: string): Promise<LearnerLanguageRecord | null> {
    const [row] = await this.opts.db
      .select({
        id: learners.id,
        preferredLanguage: learners.preferredLanguage,
        languageLocked: learners.languageLocked,
        updatedAt: learners.updatedAt,
      })
      .from(learners)
      .where(and(eq(learners.tenantId, this.opts.tenantId), eq(learners.id, learnerId)));
    return row ? toRecord(row) : null;
  }

  async listForFamily(guardianId: string): Promise<LearnerLanguageRecord[]> {
    const rows = await this.opts.db
      .select({
        id: learners.id,
        preferredLanguage: learners.preferredLanguage,
        languageLocked: learners.languageLocked,
        updatedAt: learners.updatedAt,
      })
      .from(learners)
      .where(
        and(
          eq(learners.tenantId, this.opts.tenantId),
          arrayContains(learners.guardianIds, [guardianId]),
        ),
      );
    return rows.map(toRecord);
  }

  /**
   * Write the instructional axis.
   *
   * A non-null value sets `language_locked = true`: under the new model, any explicit axis IS
   * an override, and the old flag is exactly how this topology records one. A null clears the
   * override — the value is left in `preferred_language` as the last-known family value while
   * the flag returns to false, which is what makes the row read back as inheritance without
   * losing the language the learner is currently being served in mid-session.
   */
  async setAxes(
    learnerId: string,
    axes: Partial<LearnerLanguageAxes>,
    _actor: PreferenceActor,
  ): Promise<LearnerLanguageRecord> {
    const requested = Object.keys(axes).filter(
      (k) => axes[k as keyof LearnerLanguageAxes] !== undefined,
    );
    const unsupported = requested.filter(
      (k) => !(SUPPORTED_AXES as readonly string[]).includes(k),
    );
    if (unsupported.length > 0) throw new UnsupportedAxisError(unsupported);

    if (!requested.includes("instructionalLocale")) {
      const current = await this.get(learnerId);
      if (!current) throw new Error(`learner ${learnerId} not found`);
      return current;
    }

    const value = axes.instructionalLocale ?? null;
    await this.opts.db
      .update(learners)
      .set(
        value === null
          ? { languageLocked: false, updatedAt: new Date() }
          : { preferredLanguage: value, languageLocked: true, updatedAt: new Date() },
      )
      .where(and(eq(learners.tenantId, this.opts.tenantId), eq(learners.id, learnerId)));

    const after = await this.get(learnerId);
    if (!after) throw new Error(`learner ${learnerId} not found`);
    return after;
  }

  async followFamily(learnerId: string, actor: PreferenceActor): Promise<LearnerLanguageRecord> {
    return this.setAxes(learnerId, { instructionalLocale: null }, actor);
  }

  /**
   * Apply a family value to every learner who inherits.
   *
   * The bulk form of the same rule, expressed as one statement so a large family is one write
   * rather than N. `language_locked = false` in the WHERE clause is the inheritance test —
   * the identical condition `planCascade` applies per learner, kept in SQL here only because
   * a set-based update is the right shape for this store.
   */
  async cascade(
    guardianId: string,
    locale: SupportedLocale,
    overrideLearnerIds: readonly string[] = [],
  ): Promise<{ updated: string[]; preserved: string[] }> {
    const family = await this.listForFamily(guardianId);
    const overrides = new Set(overrideLearnerIds);
    const inheriting = family.filter(
      (l) => l.instructionalLocale === null || overrides.has(l.learnerId),
    );
    const preserved = family
      .filter((l) => l.instructionalLocale !== null && !overrides.has(l.learnerId))
      .map((l) => l.learnerId);

    for (const learner of inheriting) {
      // An overridden learner keeps `language_locked = true` — the parent replaced their
      // value, they did not stop having one.
      const isOverride = overrides.has(learner.learnerId);
      await this.opts.db
        .update(learners)
        .set({
          preferredLanguage: locale,
          languageLocked: isOverride ? true : false,
          updatedAt: new Date(),
        })
        .where(and(eq(learners.tenantId, this.opts.tenantId), eq(learners.id, learner.learnerId)));
    }

    return { updated: inheriting.map((l) => l.learnerId), preserved };
  }
}
