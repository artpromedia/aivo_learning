-- Down migration for 0060_browser_focus_sessions. Dropping the table loses
-- browser session history (an additive feature table; nothing else
-- references it) and returns the web surface to the pre-F10 device
-- projection when paired with the code rollback.
DROP INDEX IF EXISTS "browser_focus_context_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "browser_focus_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "browser_focus_operation_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "browser_focus_sessions";
