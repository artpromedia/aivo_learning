ALTER TABLE "role_task_requests" ADD COLUMN "completion_evidence_kind" varchar(24);
--> statement-breakpoint
ALTER TABLE "role_task_requests" ADD COLUMN "completion_evidence_id" uuid;
