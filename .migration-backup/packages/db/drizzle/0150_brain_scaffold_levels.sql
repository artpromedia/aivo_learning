ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "scaffold_levels" jsonb DEFAULT '{}';
