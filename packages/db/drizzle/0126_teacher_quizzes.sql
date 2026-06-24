CREATE TABLE "teacher_quizzes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
	"teacher_user_id" uuid NOT NULL REFERENCES "users"("id"),
	"title" varchar(255) NOT NULL,
	"subject" varchar(120),
	"description" text,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
	"quiz_id" uuid NOT NULL REFERENCES "teacher_quizzes"("id"),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"type" varchar(24) NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb,
	"correct_answer" text DEFAULT '' NOT NULL,
	"points" real DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
	"quiz_id" uuid NOT NULL REFERENCES "teacher_quizzes"("id"),
	"learner_id" uuid NOT NULL REFERENCES "learners"("id"),
	"status" varchar(20) DEFAULT 'submitted' NOT NULL,
	"score" real DEFAULT 0 NOT NULL,
	"max_score" real DEFAULT 0 NOT NULL,
	"pct_correct" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"submitted_at" timestamp,
	"graded_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "quiz_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
	"submission_id" uuid NOT NULL REFERENCES "quiz_submissions"("id"),
	"question_id" uuid NOT NULL REFERENCES "quiz_questions"("id"),
	"response" text,
	"is_correct" boolean DEFAULT false NOT NULL,
	"points_earned" real DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_teacher_quizzes_teacher" ON "teacher_quizzes" USING btree ("tenant_id","teacher_user_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_questions_quiz" ON "quiz_questions" USING btree ("quiz_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_submissions_quiz" ON "quiz_submissions" USING btree ("quiz_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_responses_submission" ON "quiz_responses" USING btree ("submission_id");
