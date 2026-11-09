-- =============================================================================
-- Help Center tables — journaled mirror for the CENTRAL database.
-- The help-center image ships its own self-contained copy of this migration
-- (apps/help-center/src/server/db/migrations/0001_help_center.sql); this file
-- brings the same tables into the journaled packages/db migration chain so a
-- fresh central DB matches src/schema/help-center.ts (schema-drift guardrail).
-- Both copies are IF NOT EXISTS throughout, so applying one after the other in
-- either order is a no-op — keep the two files in lockstep when editing.
-- =============================================================================

CREATE TABLE IF NOT EXISTS help_categories (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         varchar(128) NOT NULL,
  title        varchar(200) NOT NULL,
  description  text NOT NULL DEFAULT '',
  icon         varchar(64),
  emoji        varchar(16),
  accent       varchar(64),
  audiences    jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order   integer NOT NULL DEFAULT 0,
  featured     boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS help_categories_slug_uidx ON help_categories (slug);

CREATE TABLE IF NOT EXISTS help_articles (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug              varchar(160) NOT NULL,
  title             varchar(256) NOT NULL,
  summary           text NOT NULL DEFAULT '',
  body              text NOT NULL DEFAULT '',
  category_id       uuid REFERENCES help_categories(id),
  subcategory_id    varchar(128),
  audiences         jsonb NOT NULL DEFAULT '[]'::jsonb,
  product_areas     jsonb NOT NULL DEFAULT '[]'::jsonb,
  tags              jsonb NOT NULL DEFAULT '[]'::jsonb,
  locale            varchar(10) NOT NULL DEFAULT 'en',
  status            varchar(16) NOT NULL DEFAULT 'draft',
  visibility        varchar(16) NOT NULL DEFAULT 'public',
  owner_user_id     uuid,
  reviewer_user_id  uuid,
  version           integer NOT NULL DEFAULT 1,
  product_version   varchar(32),
  published_at      timestamptz,
  last_reviewed_at  timestamptz,
  expires_review_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS help_articles_slug_locale_uidx ON help_articles (slug, locale);
CREATE INDEX IF NOT EXISTS help_articles_category_idx   ON help_articles (category_id);
CREATE INDEX IF NOT EXISTS help_articles_status_idx     ON help_articles (status);
CREATE INDEX IF NOT EXISTS help_articles_visibility_idx ON help_articles (visibility);
CREATE INDEX IF NOT EXISTS help_articles_locale_idx     ON help_articles (locale);

-- Full-text search: a generated tsvector over title (A), summary (B), body (C),
-- weighted for relevance. GIN index for fast ranked queries with to_tsquery.
ALTER TABLE help_articles
  ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title, '')),   'A') ||
    setweight(to_tsvector('simple', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(body, '')),    'C')
  ) STORED;
CREATE INDEX IF NOT EXISTS help_articles_search_idx ON help_articles USING gin (search_vector);

CREATE TABLE IF NOT EXISTS help_article_versions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id    uuid NOT NULL,
  version       integer NOT NULL,
  status        varchar(16) NOT NULL,
  snapshot      jsonb NOT NULL,
  action        varchar(48) NOT NULL,
  actor_user_id uuid,
  actor_role    varchar(32),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_article_versions_article_idx ON help_article_versions (article_id, version);

CREATE TABLE IF NOT EXISTS help_article_localizations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id    uuid NOT NULL,
  locale        varchar(10) NOT NULL,
  title         varchar(256) NOT NULL,
  summary       text NOT NULL DEFAULT '',
  body          text NOT NULL DEFAULT '',
  status        varchar(16) NOT NULL DEFAULT 'draft',
  translated_by varchar(32),
  reviewed_by   uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS help_article_localizations_uidx ON help_article_localizations (article_id, locale);

CREATE TABLE IF NOT EXISTS help_article_relations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_article_id uuid NOT NULL,
  to_article_id   uuid NOT NULL,
  kind            varchar(24) NOT NULL DEFAULT 'related'
);
CREATE INDEX IF NOT EXISTS help_article_relations_from_idx ON help_article_relations (from_article_id);

CREATE TABLE IF NOT EXISTS help_redirects (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_path  varchar(512) NOT NULL,
  to_path    varchar(512) NOT NULL,
  permanent  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS help_redirects_from_uidx ON help_redirects (from_path);

CREATE TABLE IF NOT EXISTS help_feedback (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_slug varchar(160) NOT NULL,
  helpful      boolean NOT NULL,
  reason       varchar(32),
  note         text,
  locale       varchar(10),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_feedback_slug_idx ON help_feedback (article_slug);

CREATE TABLE IF NOT EXISTS help_search_queries (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query         varchar(256) NOT NULL,
  results_count integer NOT NULL DEFAULT 0,
  locale        varchar(10),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_search_queries_created_idx ON help_search_queries (created_at);

CREATE TABLE IF NOT EXISTS help_search_failures (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query      varchar(256) NOT NULL,
  locale     varchar(10),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_search_failures_created_idx ON help_search_failures (created_at);

CREATE TABLE IF NOT EXISTS help_media (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url          text NOT NULL,
  alt          text NOT NULL DEFAULT '',
  content_type varchar(64),
  bytes        integer,
  redacted     boolean NOT NULL DEFAULT false,
  reviewed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS help_support_requests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id  varchar(32) NOT NULL,
  dedupe_key  varchar(256),
  status      varchar(24) NOT NULL DEFAULT 'received',
  ticket_id   varchar(64),
  name        varchar(200) NOT NULL,
  email       varchar(256) NOT NULL,
  role        varchar(32) NOT NULL,
  topic       varchar(48) NOT NULL,
  subject     varchar(256) NOT NULL,
  description text NOT NULL,
  org_id      varchar(128),
  attachment  jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS help_support_requests_request_id_uidx ON help_support_requests (request_id);
CREATE INDEX IF NOT EXISTS help_support_requests_email_idx  ON help_support_requests (email);
CREATE INDEX IF NOT EXISTS help_support_requests_dedupe_idx ON help_support_requests (dedupe_key);
