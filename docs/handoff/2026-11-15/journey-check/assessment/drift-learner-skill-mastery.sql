-- Simulates learner_skill_mastery as mastery-svc's SQLAlchemy create_all() makes it
-- (services/mastery-svc/src/mastery_svc/models/tables.py: every default is a Python-side
-- default, there is no server_default), for the columns of Drizzle migration 0123.
-- Only the server defaults are removed; types and the unique key are left as they are.
ALTER TABLE learner_skill_mastery
  ALTER COLUMN id DROP DEFAULT,
  ALTER COLUMN p_mastery DROP DEFAULT,
  ALTER COLUMN theta DROP DEFAULT,
  ALTER COLUMN p_init DROP DEFAULT,
  ALTER COLUMN n_obs DROP DEFAULT,
  ALTER COLUMN last_trend DROP DEFAULT,
  ALTER COLUMN recent_p DROP DEFAULT,
  ALTER COLUMN model_version DROP DEFAULT,
  ALTER COLUMN created_at DROP DEFAULT,
  ALTER COLUMN updated_at DROP DEFAULT;
