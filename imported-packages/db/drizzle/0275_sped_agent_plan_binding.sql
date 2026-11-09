-- F04: bind governed agent sessions to the learner's OWN plan structurally.
-- Application-layer checks (iep-svc routes/agent.ts) verify a supplied
-- planId against the authorized learner; this composite FK makes a
-- cross-learner plan_id unstorable even if a future write path forgets to.
-- NULL plan_id passes MATCH SIMPLE — legacy plan-less sessions stay valid.
DO $$
DECLARE mismatched integer;
BEGIN
  SELECT count(*) INTO mismatched
  FROM "sped_agent_sessions" s
  LEFT JOIN "sped_iep_plans" p
    ON p."id" = s."plan_id" AND p."learner_id" = s."learner_id"
  WHERE s."plan_id" IS NOT NULL AND p."id" IS NULL;
  IF mismatched > 0 THEN
    RAISE EXCEPTION 'sped_agent_sessions: % row(s) reference a plan_id that does not belong to their learner_id — audit and repair these rows first (this migration never deletes)', mismatched;
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" ADD CONSTRAINT "sped_iep_plans_id_learner_uq" UNIQUE ("id", "learner_id");
--> statement-breakpoint
ALTER TABLE "sped_agent_sessions" ADD CONSTRAINT "sped_agent_sessions_plan_learner_fk" FOREIGN KEY ("plan_id", "learner_id") REFERENCES "sped_iep_plans"("id", "learner_id");
