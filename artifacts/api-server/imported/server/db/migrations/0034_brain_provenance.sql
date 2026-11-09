-- Brain-clone provenance (P3): record WHICH evidence a learner's brain_states
-- row was derived from (source assessments / baseline) and the evidence
-- coverage at build time. Nullable + additive — no behavior change; existing
-- rows simply carry no provenance.
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "source_assessment_ids" jsonb;--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "source_baseline_id" text;--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "confidence" real;
