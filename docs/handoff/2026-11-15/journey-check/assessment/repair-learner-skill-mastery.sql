-- Puts back the server defaults of Drizzle migration 0123 (and schema/mastery) on the simulated table.
ALTER TABLE learner_skill_mastery
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN p_mastery SET DEFAULT 0,
  ALTER COLUMN theta SET DEFAULT 0,
  ALTER COLUMN p_init SET DEFAULT 0,
  ALTER COLUMN n_obs SET DEFAULT 0,
  ALTER COLUMN last_trend SET DEFAULT 'stable',
  ALTER COLUMN recent_p SET DEFAULT '[]'::jsonb,
  ALTER COLUMN model_version SET DEFAULT 'bkt-v1',
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET DEFAULT now();
