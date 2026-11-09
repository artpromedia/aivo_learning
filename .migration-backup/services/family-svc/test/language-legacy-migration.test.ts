/**
 * Migration 0234 against LEGACY data.
 *
 * The dangerous half of this workstream is not the new tables — it is the existing
 * `language_profiles` rows. Two things had to be true of the migration and neither is
 * self-evident:
 *
 *   1. **No clinical field is touched.** `language_profiles` carries a speech-language
 *      profile — dominance by domain, processing speed, code-switching frequency — that a
 *      pathologist wrote. A migration that "tidied" any of it would destroy assessment data
 *      to make room for a UI preference.
 *
 *   2. **A learner who already had an instruction language keeps it through the first
 *      cascade under the new rules.** Before 0234 there was no way to record "this child has
 *      their own language"; the only evidence is a non-null `preferred_instruction_language`,
 *      because the old cascade wrote it. The backfill therefore marks exactly those rows as
 *      overrides. Had it defaulted the other way — every legacy learner an override — the
 *      first cascade would have preserved the entire estate and changed nothing at all.
 *
 * These tests reconstruct legacy rows with raw SQL (the pre-0234 column set only), then
 * re-run the backfill statement and assert both properties.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  return { db };
}

async function teardown(db: any) {
  try {
    await db.$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

/** A learner row plus a legacy-shaped language profile, written with the pre-0234 columns. */
async function seedLegacy(
  db: any,
  opts: { instructionLanguage: string | null },
): Promise<{ learnerId: string; tenantId: string }> {
  const { tenants, users, learners } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  const [tenant] = await db
    .insert(tenants)
    .values({ name: `legacy-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "legacy-parent",
      role: "PARENT",
      email: `legacy-p-${stamp}@test.local`,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "legacy-learner",
      role: "LEARNER",
      email: `legacy-l-${stamp}@test.local`,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Legacy Learner",
    } as any)
    .returning();

  // Written through raw SQL naming ONLY the pre-0234 columns, so the row is exactly what a
  // database upgraded in place would contain. The four new columns take their defaults.
  await db.execute(sql`
    INSERT INTO language_profiles (
      learner_id, primary_language, secondary_languages, dominance_by_domain,
      processing_speed, code_switching_frequency, preferred_instruction_language
    ) VALUES (
      ${learner.id}, 'es', ${JSON.stringify(["en", "pt"])}::jsonb,
      ${JSON.stringify({ academic: "en", social: "es" })}::jsonb,
      ${JSON.stringify({ es: 1.0, en: 0.72 })}::jsonb,
      0.42, ${opts.instructionLanguage}
    )
  `);

  return { learnerId: learner.id, tenantId: tenant.id };
}

const profileOf = async (db: any, learnerId: string) => {
  const { languageProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(languageProfiles)
    .where(eq(languageProfiles.learnerId, learnerId));
  return row;
};

/** Re-run 0234's backfill statement verbatim, as an upgrade of existing rows would. */
async function runBackfill(db: any) {
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`
    UPDATE "language_profiles"
       SET "follow_family_default" = false
     WHERE "preferred_instruction_language" IS NOT NULL
       AND "preferred_instruction_language" <> ''
  `);
}

/* -------------------------------------------------------------------------- */

test(
  "the migration preserves every clinical field on a legacy profile",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    try {
      const { learnerId } = await seedLegacy(db, { instructionLanguage: "en" });
      await runBackfill(db);

      const row = await profileOf(db, learnerId);
      // A pathologist's assessment, byte for byte.
      assert.equal(row.primaryLanguage, "es");
      assert.deepEqual(row.secondaryLanguages, ["en", "pt"]);
      assert.deepEqual(row.dominanceByDomain, { academic: "en", social: "es" });
      assert.deepEqual(row.processingSpeed, { es: 1.0, en: 0.72 });
      assert.ok(Math.abs(row.codeSwitchingFrequency - 0.42) < 1e-6);
      assert.equal(row.preferredInstructionLanguage, "en");
    } finally {
      await teardown(db);
    }
  },
);

test(
  "a legacy learner WITH an instruction language becomes an override the first cascade preserves",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    try {
      const { learnerId, tenantId } = await seedLegacy(db, { instructionLanguage: "en" });
      await runBackfill(db);

      const row = await profileOf(db, learnerId);
      assert.equal(row.followFamilyDefault, false, "carries their own language");

      // And the shared planner agrees — the same function preview and apply both call.
      const { planCascade } = await import("@aivo/i18n-contract");
      const { FamilyLearnerLanguageRepository } = await import(
        "../src/lib/learner-language-repository.js"
      );
      const repo = new FamilyLearnerLanguageRepository({ db, tenantId });
      const record = await repo.get(learnerId);
      assert.equal(record?.instructionalLocale, "en");
      assert.equal(
        planCascade([record!], ["instructional"])[0].outcome,
        "preserved",
        "a legacy choice survives the first cascade under the new rules",
      );
    } finally {
      await teardown(db);
    }
  },
);

test(
  "a legacy learner WITHOUT an instruction language keeps inheriting",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    try {
      const { learnerId, tenantId } = await seedLegacy(db, { instructionLanguage: null });
      await runBackfill(db);

      const row = await profileOf(db, learnerId);
      assert.equal(row.followFamilyDefault, true);
      assert.equal(row.communicationLanguage, null);
      assert.equal(row.assessmentLanguage, null);
      assert.equal(row.curriculumLanguage, null);

      const { planCascade } = await import("@aivo/i18n-contract");
      const { FamilyLearnerLanguageRepository } = await import(
        "../src/lib/learner-language-repository.js"
      );
      const repo = new FamilyLearnerLanguageRepository({ db, tenantId });
      const record = await repo.get(learnerId);
      // Had the backfill defaulted the other way, this learner would be frozen against every
      // future cascade for a choice nobody ever made.
      assert.equal(planCascade([record!], ["instructional"])[0].outcome, "will_change");
    } finally {
      await teardown(db);
    }
  },
);

test(
  "the backfill is idempotent — re-running it changes nothing",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    try {
      const { learnerId } = await seedLegacy(db, { instructionLanguage: "fr" });
      await runBackfill(db);
      const first = await profileOf(db, learnerId);
      await runBackfill(db);
      await runBackfill(db);
      const third = await profileOf(db, learnerId);
      assert.equal(third.followFamilyDefault, first.followFamilyDefault);
      assert.equal(third.preferredInstructionLanguage, first.preferredInstructionLanguage);
      assert.deepEqual(third.dominanceByDomain, first.dominanceByDomain);
    } finally {
      await teardown(db);
    }
  },
);

test(
  "a legacy free-text language name reads as a normalized base code, and the raw value is untouched",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    try {
      // The old cascade accepted "German" and wrote it verbatim into a varchar(50).
      const { learnerId, tenantId } = await seedLegacy(db, { instructionLanguage: "German" });
      await runBackfill(db);

      const { FamilyLearnerLanguageRepository } = await import(
        "../src/lib/learner-language-repository.js"
      );
      const repo = new FamilyLearnerLanguageRepository({ db, tenantId });
      // The repository normalizes on READ rather than rewriting stored data, so nothing is
      // lost if the mapping ever needs revisiting.
      assert.equal((await repo.get(learnerId))?.instructionalLocale, "de");
      assert.equal((await profileOf(db, learnerId)).preferredInstructionLanguage, "German");
    } finally {
      await teardown(db);
    }
  },
);
