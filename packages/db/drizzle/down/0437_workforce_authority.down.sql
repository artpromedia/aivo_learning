-- Keep all historical authorizations and decisions on application rollback.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM workforce_identities) OR EXISTS (SELECT 1 FROM workforce_sso_assertions)
 THEN RAISE EXCEPTION 'Populated workforce authority requires forward recovery' USING ERRCODE='55000'; END IF;
END $$;
--> statement-breakpoint
DROP FUNCTION wf_consume_approval(uuid,uuid,uuid,text,text,text);
--> statement-breakpoint
DROP FUNCTION wf_consume_stepup(uuid,uuid,uuid,text);
--> statement-breakpoint
DROP FUNCTION wf_make_approval(uuid,uuid,uuid,text,text,text,timestamptz,text);
--> statement-breakpoint
DROP FUNCTION wf_approval_role(text,text,boolean);
--> statement-breakpoint
DROP FUNCTION wf_maker_ability(text);
--> statement-breakpoint
DROP FUNCTION wf_grant_live(uuid,uuid,integer,text,text);
--> statement-breakpoint
DROP FUNCTION workforce_context(uuid,uuid);
--> statement-breakpoint
DROP FUNCTION wf_ms(timestamptz);
--> statement-breakpoint
DROP TABLE workforce_review_items,workforce_reviews,workforce_access_requests,workforce_actions,workforce_stepups,workforce_sso_assertions,workforce_sessions,workforce_assignments,workforce_identities;
