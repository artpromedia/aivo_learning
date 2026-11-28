-- STU-09: the four lesson_studio_* tables enabled row level security in 0428
-- but did not force it, so the table owner bypassed the tenant policy. Force it
-- so every read and write runs inside an explicit app.tenant_id context.
ALTER TABLE "lesson_studio_assignments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_studio_generations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_studio_reviews" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_studio_step_work" FORCE ROW LEVEL SECURITY;
