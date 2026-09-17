CREATE TABLE "dsar_erasure_fences" (
	"subject_id" uuid PRIMARY KEY NOT NULL,
	"generation" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"raised_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	"released_at" timestamp
);
--> statement-breakpoint
CREATE INDEX "idx_dsar_erasure_fences_active" ON "dsar_erasure_fences" USING btree ("active");