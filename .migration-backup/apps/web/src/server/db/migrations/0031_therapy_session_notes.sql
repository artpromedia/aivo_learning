CREATE TABLE "therapy_session_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"session_id" text NOT NULL,
	"therapist_id" text NOT NULL,
	"kind" text DEFAULT 'note' NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "therapy_session_notes_session_idx" ON "therapy_session_notes" USING btree ("tenant_id","session_id");--> statement-breakpoint
CREATE INDEX "therapy_session_notes_learner_idx" ON "therapy_session_notes" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "therapy_session_notes_therapist_idx" ON "therapy_session_notes" USING btree ("tenant_id","therapist_id");
