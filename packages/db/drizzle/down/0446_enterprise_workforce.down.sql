-- Run all retention checks before the first schema change, including in nontransactional runners.
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM wf_report_subscriptions) OR EXISTS(SELECT 1 FROM workforce_policy_changes)
     OR EXISTS(SELECT 1 FROM workforce_runtime_policy) OR EXISTS(SELECT 1 FROM wf_hosted_reservations)
     OR EXISTS(SELECT 1 FROM wf_hosted_spend_policy) OR EXISTS(SELECT 1 FROM wf_provider_price_bounds)
     OR EXISTS(SELECT 1 FROM workforce_directory_users) OR EXISTS(SELECT 1 FROM workforce_directory_groups)
     OR EXISTS(SELECT 1 FROM workforce_action_challenges WHERE expires_at>now())
  THEN RAISE EXCEPTION 'Archive enterprise workforce records before rollback'; END IF;
END $$;
--> statement-breakpoint
DROP TABLE workforce_directory_members,workforce_directory_groups,workforce_directory_users;
--> statement-breakpoint
DROP TABLE wf_report_subscriptions;
--> statement-breakpoint
DROP TABLE workforce_action_challenges;
--> statement-breakpoint
DROP TABLE workforce_policy_changes;
--> statement-breakpoint
DROP TABLE workforce_runtime_policy;
--> statement-breakpoint
DROP FUNCTION wf_settle_hosted(uuid,integer);
--> statement-breakpoint
DROP FUNCTION wf_reserve_hosted(uuid,varchar,text,integer,integer,integer);
--> statement-breakpoint
DROP TABLE wf_hosted_reservations,wf_hosted_spend_policy,wf_provider_price_bounds;
