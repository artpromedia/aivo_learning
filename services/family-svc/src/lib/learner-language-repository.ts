/**
 * The microservice topology's implementation of `LearnerLanguageRepository`.
 *
 * `language_profiles` is the canonical learner-language store here. The clinical fields on
 * that table (primary/secondary languages, dominance by domain, processing speed,
 * code-switching frequency) are a speech-language profile a clinician owns; this module reads
 * and writes only the four PREFERENCE axes beside them, and never edits a clinical field —
 * setting a learner's lesson language is not a clinical assessment.
 *
 * The invariant every method upholds: an inheriting axis is `null` in the column. Not the
 * empty string, not a copy of the family value. `hasLearnerOverride` and the cascade planner
 * both read that null, so writing a copy would silently convert an inheriting learner into
 * one with an override the parent never set.
 */
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm";
import {
  languageProfiles,
  learnerAccessGrants,
  learnerParents,
  learners,
  withTenantContext,
} from "@aivo/db";
import {
  LEARNER_LANGUAGE_SCOPES,
  LEARNER_SCOPE_FIELD,
  normalizeLegacyLocale,
  type LearnerLanguageAxes,
  type LearnerLanguageRecord,
  type LearnerLanguageRepository,
  type PreferenceActor,
  type SupportedLocale,
} from "@aivo/i18n-contract";

/** The columns this repository owns, in the order the contract names them. */
type AxisColumn = "preferredInstructionLanguage" | "communicationLanguage" | "assessmentLanguage" | "curriculumLanguage";

/**
 * Contract axis → database column.
 *
 * `instructionalLocale` maps onto the pre-existing `preferred_instruction_language` rather
 * than a new column: it is the field the tutor hot path, the AAC board builder and the brain
 * directive layer already read, so renaming it would have been a migration of every consumer
 * for no behavioural gain.
 */
const AXIS_COLUMN: Record<keyof LearnerLanguageAxes, AxisColumn> = {
  instructionalLocale: "preferredInstructionLanguage",
  communicationLocale: "communicationLanguage",
  assessmentLocale: "assessmentLanguage",
  curriculumLocale: "curriculumLanguage",
};

/**
 * Read a stored axis as a supported base code, or null.
 *
 * `preferred_instruction_language` is a legacy varchar(50) that historically accepted a
 * language NAME ("German") as readily as a code, so the read normalizes. A value that cannot
 * be resolved reads as null — INHERIT — rather than being passed through: an unresolvable
 * string would otherwise reach a tutor prompt as if it were a language, and would make the
 * learner look like they carry an override when what they actually carry is corrupt data.
 */
function readAxis(raw: unknown): SupportedLocale | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  // `normalizeLegacyLocale`, not `normalizeToSupported`: rows written before this workstream
  // may hold a language NAME ("German"), because the old write path stored whatever it was
  // given. Dropping those to null would report the learner as inheriting and let the next
  // cascade overwrite the very language this read exists to preserve. The WRITE path stays
  // strict — a name is still refused there.
  return normalizeLegacyLocale(raw);
}

function toRecord(row: any): LearnerLanguageRecord {
  return {
    learnerId: row.learnerId,
    primaryLanguage: row.primaryLanguage ?? null,
    secondaryLanguages: Array.isArray(row.secondaryLanguages) ? row.secondaryLanguages : [],
    dominanceByDomain: (row.dominanceByDomain ?? {}) as Record<string, unknown>,
    processingSpeed: (row.processingSpeed ?? {}) as Record<string, unknown>,
    codeSwitchingFrequency: row.codeSwitchingFrequency ?? null,
    instructionalLocale: readAxis(row.preferredInstructionLanguage),
    communicationLocale: readAxis(row.communicationLanguage),
    assessmentLocale: readAxis(row.assessmentLanguage),
    curriculumLocale: readAxis(row.curriculumLanguage),
    followFamilyDefault: row.followFamilyDefault ?? true,
    setBy:
      row.setByUserId != null
        ? { actorId: row.setByUserId, actorName: "", actorRole: row.setByRole ?? "" }
        : null,
    setAt: row.setAt ? new Date(row.setAt).toISOString() : null,
    updatedAt: new Date(row.updatedAt ?? Date.now()).toISOString(),
  };
}

/**
 * A learner with no `language_profiles` row at all.
 *
 * Returned rather than null from `listForFamily` so a cascade can still plan for a child
 * whose profile has never been created: every axis inherits, which is the correct starting
 * state and lets the first cascade write them.
 */
function emptyRecord(learnerId: string): LearnerLanguageRecord {
  return {
    learnerId,
    primaryLanguage: null,
    secondaryLanguages: [],
    dominanceByDomain: {},
    processingSpeed: {},
    codeSwitchingFrequency: null,
    instructionalLocale: null,
    communicationLocale: null,
    assessmentLocale: null,
    curriculumLocale: null,
    followFamilyDefault: true,
    setBy: null,
    setAt: null,
    updatedAt: new Date(0).toISOString(),
  };
}

export interface FamilyLearnerLanguageRepositoryOptions {
  db: any;
  /** Tenant for the RLS context used when resolving a guardian's learners. */
  tenantId: string;
}

export class FamilyLearnerLanguageRepository implements LearnerLanguageRepository {
  constructor(private readonly opts: FamilyLearnerLanguageRepositoryOptions) {}

  async get(learnerId: string): Promise<LearnerLanguageRecord | null> {
    const [row] = await this.opts.db
      .select()
      .from(languageProfiles)
      .where(eq(languageProfiles.learnerId, learnerId))
      .limit(1);
    return row ? toRecord(row) : null;
  }

  /**
   * Every learner the guardian guards, whether or not they have a profile row.
   *
   * Guardianship here is the SAME ledger the preferences payload's
   * `capabilities.canManageFamilyLanguage` is computed from (identity-svc): the primary
   * parent (`learners.parent_id`), an ACCEPTED/ACTIVE co-parent seat (`learner_parents`),
   * or an ACCEPTED `guardian` access grant. Diverging predicates are how a co-parent came
   * to be OFFERED the cascade and then refused by it.
   *
   * Learners resolve under tenant RLS (mirroring `verifyParentOwnership`); `language_profiles`
   * itself carries no tenant column, so it is joined by learner id after the tenant-scoped
   * roster read has already decided who is in scope. The tenant predicate is explicit IN
   * ADDITION to RLS: a privileged connection (tests, ops tooling) bypasses row policies, and
   * a guardian id presented under a foreign tenant's token must resolve to zero learners.
   */
  async listForFamily(guardianId: string): Promise<LearnerLanguageRecord[]> {
    const kids: { id: string }[] = await withTenantContext(
      this.opts.db,
      this.opts.tenantId,
      async (tx: any) => {
        const asPrimary: { id: string }[] = await tx
          .select({ id: learners.id })
          .from(learners)
          .where(
            and(eq(learners.parentId, guardianId), eq(learners.tenantId, this.opts.tenantId)),
          );
        const asSeat: { id: string }[] = await tx
          .select({ id: learnerParents.learnerId })
          .from(learnerParents)
          .where(
            and(
              eq(learnerParents.userId, guardianId),
              eq(learnerParents.tenantId, this.opts.tenantId),
              inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
            ),
          );
        const asGrant: { id: string }[] = await tx
          .select({ id: learnerAccessGrants.learnerId })
          .from(learnerAccessGrants)
          .where(
            and(
              eq(learnerAccessGrants.userId, guardianId),
              eq(learnerAccessGrants.tenantId, this.opts.tenantId),
              eq(learnerAccessGrants.relationship, "guardian"),
              eq(learnerAccessGrants.status, "ACCEPTED"),
              // A time-expired guardian grant is a tombstone (C01 fix round 3,
              // F8) — the same `expires_at` rule the canonical resolver applies.
              or(isNull(learnerAccessGrants.expiresAt), gt(learnerAccessGrants.expiresAt, new Date())),
            ),
          );
        const seen = new Set<string>();
        const union: { id: string }[] = [];
        for (const row of [...asPrimary, ...asSeat, ...asGrant]) {
          if (!seen.has(row.id)) {
            seen.add(row.id);
            union.push({ id: row.id });
          }
        }
        return union;
      },
    );
    if (kids.length === 0) return [];
    const ids = kids.map((k) => k.id);
    const rows = await this.opts.db
      .select()
      .from(languageProfiles)
      .where(inArray(languageProfiles.learnerId, ids));
    const byLearner = new Map<string, LearnerLanguageRecord>(
      rows.map((r: any) => [r.learnerId, toRecord(r)]),
    );
    return ids.map((id) => byLearner.get(id) ?? emptyRecord(id));
  }

  /**
   * Write one or more axes. A `null` value CLEARS the axis back to inherit.
   *
   * `undefined` and `null` mean different things and the difference is load-bearing: an
   * absent key leaves the column alone, an explicit null writes SQL NULL. Collapsing them
   * would make "stop overriding this axis" impossible to express.
   */
  async setAxes(
    learnerId: string,
    axes: Partial<LearnerLanguageAxes>,
    actor: PreferenceActor,
  ): Promise<LearnerLanguageRecord> {
    const patch: Record<string, unknown> = {};
    for (const key of Object.keys(axes) as (keyof LearnerLanguageAxes)[]) {
      const value = axes[key];
      if (value === undefined) continue;
      patch[AXIS_COLUMN[key]] = value === null ? null : value;
    }
    if (Object.keys(patch).length === 0) {
      const current = await this.get(learnerId);
      if (current) return current;
    }

    const now = new Date();
    // Any explicit axis value means this learner no longer follows the family. Clearing every
    // axis to null is the opposite statement, so the flag is derived from the resulting row
    // rather than from the patch alone.
    const existing = await this.get(learnerId);
    const merged: LearnerLanguageAxes = {
      instructionalLocale: existing?.instructionalLocale ?? null,
      communicationLocale: existing?.communicationLocale ?? null,
      assessmentLocale: existing?.assessmentLocale ?? null,
      curriculumLocale: existing?.curriculumLocale ?? null,
      ...Object.fromEntries(
        (Object.keys(axes) as (keyof LearnerLanguageAxes)[])
          .filter((k) => axes[k] !== undefined)
          .map((k) => [k, axes[k] ?? null]),
      ),
    };
    const anyOverride = LEARNER_LANGUAGE_SCOPES.some(
      (scope) => merged[LEARNER_SCOPE_FIELD[scope]] !== null,
    );

    const audit = {
      followFamilyDefault: !anyOverride,
      setByUserId: actor.actorId,
      setByRole: actor.actorRole,
      setAt: now,
      updatedAt: now,
    };

    if (existing) {
      await this.opts.db
        .update(languageProfiles)
        .set({ ...patch, ...audit })
        .where(eq(languageProfiles.learnerId, learnerId));
    } else {
      // A learner with no profile yet. `primary_language` is NOT NULL on the clinical side,
      // so it is seeded from the instructional axis — the only language signal this write
      // actually carries. It is never overwritten on a later update.
      const seed =
        merged.instructionalLocale ?? merged.communicationLocale ?? merged.curriculumLocale ?? "en";
      await this.opts.db.insert(languageProfiles).values({
        learnerId,
        primaryLanguage: seed,
        ...patch,
        ...audit,
      });
    }

    const after = await this.get(learnerId);
    if (!after) throw new Error(`language profile write did not persist for learner ${learnerId}`);
    return after;
  }

  /**
   * Clear all four axes so the learner reads through to the family default again.
   *
   * The previous values are not lost: the cascade batch record and the audit row hold them,
   * which is what lets a parent undo an accidental "follow the family" within the window.
   */
  async followFamily(learnerId: string, actor: PreferenceActor): Promise<LearnerLanguageRecord> {
    return this.setAxes(
      learnerId,
      {
        instructionalLocale: null,
        communicationLocale: null,
        assessmentLocale: null,
        curriculumLocale: null,
      },
      actor,
    );
  }
}

export { AXIS_COLUMN, readAxis, toRecord, emptyRecord };
