-- DB-02 (CC9; audit AT1, SL5; requested by Devin for DV3): core AAC words
-- stored in English under a non-English locale are backed up and removed,
-- so the board is seeded again in the language it is actually served in.
--
-- Before DV3, family-svc's ensureCoreVocabulary seeded the 16-word English
-- core set (the only set that existed) under whatever locale the learner
-- asked for, so a Spanish-speaking child's board said `es` and showed
-- English words (AT1). DV3 stores rows under the language their labels are
-- in and tells the parent when the board falls back to English. The rows
-- written before it are still there, and still claim the wrong language.
--
-- A row is repaired when all of these hold:
--   * kind = 'core';
--   * its locale is not English (`en` or `en-*`, any case);
--   * (symbol_key, label) is exactly one of the 16 English core pairs that
--     were seeded, so a label a parent changed is left alone;
--   * its learner is not under an erasure fence.
-- Each repaired row is copied whole into aac_vocabulary_locale_repairs, then
-- deleted. The next board request seeds the served language again
-- (ensureCoreVocabulary). A position or colour someone changed on a
-- repaired row is in the backup; it is not carried onto the new row.
CREATE TABLE IF NOT EXISTS "aac_vocabulary_locale_repairs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "vocabulary_id" uuid NOT NULL,
  "locale" varchar(16) NOT NULL,
  "label" varchar(128) NOT NULL,
  "symbol_key" varchar(128) NOT NULL,
  "kind" "aac_word_kind" NOT NULL,
  "grid_row" integer NOT NULL,
  "grid_col" integer NOT NULL,
  "background_color" varchar(16),
  "row_created_at" timestamp NOT NULL,
  "row_updated_at" timestamp NOT NULL,
  "migration" varchar(80) NOT NULL DEFAULT '0479_aac_vocabulary_locale_repair',
  "repaired_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "aac_vocabulary_locale_repairs_row_uidx"
  ON "aac_vocabulary_locale_repairs" ("vocabulary_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "aac_vocabulary_locale_repairs_learner_idx"
  ON "aac_vocabulary_locale_repairs" ("tenant_id", "learner_id");
--> statement-breakpoint
ALTER TABLE "aac_vocabulary_locale_repairs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "aac_vocabulary_locale_repairs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "aac_vocabulary_locale_repairs_tenant" ON "aac_vocabulary_locale_repairs";
--> statement-breakpoint
CREATE POLICY "aac_vocabulary_locale_repairs_tenant" ON "aac_vocabulary_locale_repairs"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'aac_vocabulary_locale_repairs' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.aac_vocabulary_locale_repairs
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
--> statement-breakpoint
-- Back up, then delete, in one statement. Re-running changes nothing.
WITH english_core ("symbol_key", "label") AS (
  VALUES ('i', 'I'), ('you', 'you'), ('want', 'want'), ('go', 'go'),
         ('more', 'more'), ('stop', 'stop'), ('help', 'help'), ('like', 'like'),
         ('yes', 'yes'), ('no', 'no'), ('all_done', 'all done'), ('play', 'play'),
         ('it', 'it'), ('that', 'that'), ('what', 'what'), ('feel', 'feel')
), mislabelled AS (
  SELECT v.*, l."tenant_id"
    FROM "aac_vocabulary" v
    JOIN "learners" l ON l."id" = v."learner_id"
    JOIN english_core e ON e."symbol_key" = v."symbol_key" AND e."label" = v."label"
   WHERE v."kind" = 'core'
     AND lower(v."locale") <> 'en'
     AND lower(v."locale") NOT LIKE 'en-%'
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" f WHERE f."subject_id" = v."learner_id")
   FOR UPDATE OF v
), backup AS (
  INSERT INTO "aac_vocabulary_locale_repairs"
    ("tenant_id", "learner_id", "vocabulary_id", "locale", "label", "symbol_key", "kind",
     "grid_row", "grid_col", "background_color", "row_created_at", "row_updated_at")
  SELECT "tenant_id", "learner_id", "id", "locale", "label", "symbol_key", "kind",
         "grid_row", "grid_col", "background_color", "created_at", "updated_at"
    FROM mislabelled
  ON CONFLICT ("vocabulary_id") DO NOTHING
  RETURNING "vocabulary_id"
)
DELETE FROM "aac_vocabulary" v
 USING backup b
 WHERE v."id" = b."vocabulary_id";
