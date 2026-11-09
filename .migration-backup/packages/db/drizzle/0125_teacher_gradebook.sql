CREATE TABLE "grade_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
	"teacher_user_id" uuid NOT NULL REFERENCES "users"("id"),
	"name" varchar(120) NOT NULL,
	"weight" real DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grade_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
	"teacher_user_id" uuid NOT NULL REFERENCES "users"("id"),
	"category_id" uuid REFERENCES "grade_categories"("id"),
	"title" varchar(255) NOT NULL,
	"max_points" real DEFAULT 100 NOT NULL,
	"due_date" timestamp,
	"status" varchar(20) DEFAULT 'published' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grade_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
	"assignment_id" uuid NOT NULL REFERENCES "grade_assignments"("id"),
	"learner_id" uuid NOT NULL REFERENCES "learners"("id"),
	"points_earned" real,
	"notes" text,
	"graded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_grade_categories_teacher" ON "grade_categories" USING btree ("tenant_id","teacher_user_id");--> statement-breakpoint
CREATE INDEX "idx_grade_assignments_teacher" ON "grade_assignments" USING btree ("tenant_id","teacher_user_id");--> statement-breakpoint
CREATE INDEX "idx_grade_scores_assignment" ON "grade_scores" USING btree ("assignment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_grade_scores_assignment_learner" ON "grade_scores" USING btree ("assignment_id","learner_id");
