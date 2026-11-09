CREATE TABLE "learner_teachers" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"status" varchar(20) DEFAULT 'PENDING' NOT NULL,
	"source" varchar(20) DEFAULT 'district' NOT NULL,
	"classroom_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "learner_teachers_teacher_idx" ON "learner_teachers" USING btree ("tenant_id","teacher_id");--> statement-breakpoint
CREATE INDEX "learner_teachers_learner_idx" ON "learner_teachers" USING btree ("tenant_id","learner_id");
