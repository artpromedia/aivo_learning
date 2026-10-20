-- Complete Learning Experience E3 — teacher prepare, teach and review.
-- Owner: learning-svc. Contracts: classroom-live/v1, classroom-signals/v1,
-- classroom-review/v1.
--
-- 1. classroom_co_teachers — canonical co-teacher scope for a `classrooms`
--    row, written only under school-admin scope. Authority for a class is the
--    teacher of record (classrooms.teacher_id) OR an active row here; a
--    client classId is never authority. No backfill from the disconnected
--    admin-console jsonb (admin_classrooms.co_teacher_ids uses string ids
--    that do not reference `classrooms`); that sync is an owner follow-up.
-- 2. instructional_groups / _members — temporary, objective-specific,
--    reversible groups with neutral learner-visible names.
-- 3. classroom_live_sessions — one live session per classroom, bound to ONE
--    assignment version; an auto-end horizon (ends_by) and a monotonic
--    command sequence. Commands carry session id + seq + expiry, so a delayed
--    pause can never reach a later lesson.
-- 4. classroom_session_participants — attendance/join status kept apart
--    from understanding. The learner's break (learner_break), the teacher's
--    stop (teacher_stopped) and the access hold (derived from open
--    access_issue requests) are independent; personal_state materializes
--    them so no actor can clear another's state.
-- 5. classroom_session_commands / classroom_help_requests — idempotent
--    ordered command ledger and explicit help requests.

CREATE TABLE IF NOT EXISTS "classroom_co_teachers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "classroom_id" uuid NOT NULL REFERENCES "classrooms"("id"),
  "user_id" uuid NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('active','removed')),
  "added_by_user_id" uuid NOT NULL,
  "added_at" timestamp with time zone DEFAULT now() NOT NULL,
  "removed_at" timestamp with time zone,
  "removed_by_user_id" uuid
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "classroom_co_teachers_active_uq" ON "classroom_co_teachers" ("classroom_id","user_id") WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "classroom_co_teachers_user_idx" ON "classroom_co_teachers" ("user_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "instructional_groups" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "classroom_id" uuid NOT NULL REFERENCES "classrooms"("id"),
  "objective_ref" text NOT NULL,
  "display_name" varchar(40) NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('active','dissolved')),
  "created_by_user_id" uuid NOT NULL,
  "client_request_id" text NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "dissolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "instructional_groups_client_uq" ON "instructional_groups" ("classroom_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "instructional_groups_classroom_idx" ON "instructional_groups" ("classroom_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "instructional_group_members" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "group_id" uuid NOT NULL REFERENCES "instructional_groups"("id"),
  "added_at" timestamp with time zone DEFAULT now() NOT NULL,
  "removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "instructional_group_members_active_uq" ON "instructional_group_members" ("group_id","learner_id") WHERE "removed_at" IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "classroom_live_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "classroom_id" uuid NOT NULL REFERENCES "classrooms"("id"),
  "assignment_id" uuid NOT NULL REFERENCES "teacher_lesson_assignments"("id"),
  "assignment_version" integer NOT NULL,
  "objective_ref" text,
  "started_by_user_id" uuid NOT NULL,
  "lead_user_id" uuid NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('live','ended')),
  "class_mode" text DEFAULT 'individual' NOT NULL CHECK ("class_mode" IN ('individual','class_paused','group_instruction')),
  "group_instruction_group_id" uuid,
  "command_seq" integer DEFAULT 0 NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "client_request_id" text NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ends_by" timestamp with time zone NOT NULL,
  "ended_at" timestamp with time zone,
  "end_reason" text,
  CONSTRAINT "classroom_live_sessions_group_mode_ck" CHECK (("class_mode" = 'group_instruction') = ("group_instruction_group_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "classroom_live_sessions_one_live_uq" ON "classroom_live_sessions" ("classroom_id") WHERE "status" = 'live';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "classroom_live_sessions_client_uq" ON "classroom_live_sessions" ("classroom_id","client_request_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "classroom_session_participants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "live_session_id" uuid NOT NULL REFERENCES "classroom_live_sessions"("id"),
  "join_status" text NOT NULL CHECK ("join_status" IN ('expected','joined','left','absent','removed')),
  "lesson_session_id" uuid,
  "personal_state" text DEFAULT 'working' NOT NULL CHECK ("personal_state" IN ('working','personal_break','stopped','access_hold')),
  "personal_state_reason" text,
  "learner_break" boolean DEFAULT false NOT NULL,
  "teacher_stopped" boolean DEFAULT false NOT NULL,
  "joined_at" timestamp with time zone,
  "last_seen_at" timestamp with time zone,
  "left_at" timestamp with time zone,
  "last_acked_seq" integer DEFAULT 0 NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "classroom_session_participants_uq" ON "classroom_session_participants" ("live_session_id","learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "classroom_session_participants_learner_idx" ON "classroom_session_participants" ("tenant_id","learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "classroom_session_commands" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "live_session_id" uuid NOT NULL REFERENCES "classroom_live_sessions"("id"),
  "seq" integer NOT NULL,
  "kind" text NOT NULL CHECK ("kind" IN ('pause_class','resume_class','start_group_instruction','end_group_instruction','stop_learner','resume_learner','end_session')),
  "target_kind" text NOT NULL CHECK ("target_kind" IN ('all','group','learner')),
  "group_id" uuid,
  "learner_id" uuid,
  "issued_by_user_id" uuid NOT NULL,
  "client_command_id" text NOT NULL,
  "issued_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "disposition" text NOT NULL CHECK ("disposition" IN ('applied','expired','refused','stale_session')),
  "refusal_reason" text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "classroom_session_commands_seq_uq" ON "classroom_session_commands" ("live_session_id","seq");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "classroom_session_commands_client_uq" ON "classroom_session_commands" ("live_session_id","client_command_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "classroom_help_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "live_session_id" uuid NOT NULL REFERENCES "classroom_live_sessions"("id"),
  "kind" text NOT NULL CHECK ("kind" IN ('help','check_in','access_issue')),
  "status" text NOT NULL CHECK ("status" IN ('open','acknowledged','resolved','cancelled','expired')),
  "client_request_id" text NOT NULL,
  "acknowledged_by_user_id" uuid,
  "acknowledged_at" timestamp with time zone,
  "resolved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "classroom_help_requests_client_uq" ON "classroom_help_requests" ("live_session_id","learner_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "classroom_help_requests_open_idx" ON "classroom_help_requests" ("live_session_id","status");
