-- Owner decision 2026-12-06, on Devin's DV17 request: two school staff roles
-- for the special-needs fix.
--   INTERVENER    a deafblind learner's one-to-one intervener.
--   SCHOOL_NURSE  a school nurse, who receives health-check requests.
--
-- Least privilege. @aivo/security bundles no permission with either role, so
-- holding the role opens no learner record by itself. A service grants access
-- by role and by assignment: family-svc's role-task feed serves each role only
-- the task kinds in @aivo/role-tasks, and a nurse receives an adult alert only
-- as a named DB-07 recipient. Neither role is added to roster teacher links,
-- brain approvers or any staff list here; each owner adds it where a task needs
-- it, through review.
--
-- PostgreSQL appends both values at the end of the enum.
ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'INTERVENER';
--> statement-breakpoint
ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'SCHOOL_NURSE';
