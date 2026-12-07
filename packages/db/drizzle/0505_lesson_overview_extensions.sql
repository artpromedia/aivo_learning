CREATE TABLE "lesson_overview_extensions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "lesson_content_hash" varchar(71) NOT NULL,
  "delivery_level" varchar(2) NOT NULL,
  "reading_demand" varchar(2),
  "locale" varchar(63) NOT NULL,
  "status" text NOT NULL,
  "extension" jsonb,
  "lease_token" uuid,
  "lease_expires_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lesson_overview_extension_cell_uq" UNIQUE NULLS NOT DISTINCT (
    "lesson_content_hash", "delivery_level", "reading_demand", "locale"
  ),
  CONSTRAINT "lesson_overview_extension_cell_ck" CHECK (
    "lesson_content_hash" ~ '^sha256:[a-f0-9]{64}$'
    AND "delivery_level" ~ '^(K|[1-9]|1[0-2])$'
    AND ("reading_demand" IS NULL OR "reading_demand" ~ '^(K|[1-9]|1[0-2])$')
    AND "locale" ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'
  ),
  CONSTRAINT "lesson_overview_extension_state_ck" CHECK (
    ("status" = 'processing' AND "extension" IS NULL AND "lease_token" IS NOT NULL AND "lease_expires_at" IS NOT NULL)
    OR (
      "status" IN ('verified', 'rejected', 'not_run')
      AND "lease_token" IS NULL AND "lease_expires_at" IS NULL
      AND (
        ("status" = 'not_run' AND "extension" IS NULL)
        OR (
          "extension" IS NOT NULL AND jsonb_typeof("extension") = 'object'
          AND COALESCE("extension"->'verification'->>'status' = "status", false)
          AND COALESCE("extension"->>'lesson_content_hash' = "lesson_content_hash", false)
          AND COALESCE("extension"->>'locale' = "locale", false)
          AND COALESCE("extension"->'level'->>'delivery_level' = "delivery_level", false)
          AND ("extension"->'level'->>'reading_demand') IS NOT DISTINCT FROM "reading_demand"
        )
      )
    )
  ),
  CONSTRAINT "lesson_overview_verified_checks_ck" CHECK (
    "status" <> 'verified'
    OR "extension" @> '{"verification":{"checks":{"facts_match_lesson":true,"level_fit":true,"no_lesson_item_revealed":true,"objective_aligned":true}}}'::jsonb
  )
);
