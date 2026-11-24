CREATE TABLE prelearner_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid NOT NULL REFERENCES learners(id),
  source text NOT NULL CHECK(source IN ('family','district')),
  coordinator_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 0,
  started_at timestamptz,
  manifest jsonb,
  CHECK ((started_at IS NULL) = (manifest IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX prelearner_active_source ON prelearner_cycles (tenant_id, learner_id, source) WHERE archived_at IS NULL;
--> statement-breakpoint
CREATE TABLE prelearner_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES prelearner_cycles(id),
  respondent_id uuid NOT NULL REFERENCES users(id),
  role text NOT NULL CHECK(role IN ('primary','second','caregiver','teacher','therapist','support')),
  is_self boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK(status IN ('requested','draft','submitted','declined','expired','revoked')),
  revision integer NOT NULL DEFAULT 1 CHECK(revision > 0),
  link_version integer NOT NULL DEFAULT 1,
  consented_at timestamptz,
  consent_notice_version text,
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  events jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE(id,cycle_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX prelearner_active_author ON prelearner_requests(cycle_id,respondent_id) WHERE status <> 'revoked';
--> statement-breakpoint
CREATE UNIQUE INDEX prelearner_one_coordinator_request ON prelearner_requests(cycle_id) WHERE is_self;
--> statement-breakpoint
CREATE TABLE prelearner_drafts (
  request_id uuid NOT NULL REFERENCES prelearner_requests(id),
  revision integer NOT NULL,
  version integer NOT NULL CHECK(version > 0),
  cells jsonb NOT NULL,
  cursor text,
  saved_at timestamptz NOT NULL,
  PRIMARY KEY (request_id,revision)
);
--> statement-breakpoint
CREATE TABLE prelearner_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL,
  request_id uuid NOT NULL,
  revision integer NOT NULL,
  receipt jsonb NOT NULL,
  UNIQUE(request_id,revision),
  FOREIGN KEY (request_id,cycle_id) REFERENCES prelearner_requests(id,cycle_id)
);
--> statement-breakpoint
CREATE TABLE prelearner_links (
  token_hash text PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES prelearner_requests(id),
  link_version integer NOT NULL,
  expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE prelearner_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES prelearner_requests(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  revision integer NOT NULL,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE prelearner_mutations (
  cycle_id uuid NOT NULL REFERENCES prelearner_cycles(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  mutation_key text NOT NULL,
  fingerprint text NOT NULL,
  result_revision integer,
  PRIMARY KEY (cycle_id,actor_id,mutation_key)
);
--> statement-breakpoint
CREATE FUNCTION prelearner_preserve_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Correction requires a new assessment revision';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER prelearner_receipt_no_rewrite BEFORE UPDATE ON prelearner_receipts
FOR EACH ROW EXECUTE FUNCTION prelearner_preserve_receipt();
--> statement-breakpoint
CREATE FUNCTION prelearner_preserve_started_plan() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.started_at IS NOT NULL AND (NEW.started_at IS DISTINCT FROM OLD.started_at OR NEW.manifest IS DISTINCT FROM OLD.manifest) THEN
    RAISE EXCEPTION 'A started discovery manifest cannot be rewritten';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER prelearner_manifest_no_rewrite BEFORE UPDATE OF manifest, started_at ON prelearner_cycles
FOR EACH ROW EXECUTE FUNCTION prelearner_preserve_started_plan();

--> statement-breakpoint
-- Companion for 0427_school_support_team. Rows only project current school-provisioned seats.
-- SECURITY INVOKER preserves the caller's table privileges and tenant row policies.
CREATE VIEW prelearner_school_team_current WITH (security_invoker = true) AS
SELECT m.tenant_id,
       m.learner_id,
       m.school_id,
       m.id AS membership_id,
       m.staff_user_id AS person_id,
       u.name AS display_name,
       u.email AS email,
       CASE WHEN m.role = 'therapist' THEN 'therapist' ELSE 'support' END AS respondent_role
FROM school_support_memberships m
JOIN learners l ON l.id = m.learner_id AND l.tenant_id = m.tenant_id AND l.school_id = m.school_id
JOIN schools s ON s.id = m.school_id AND s.tenant_id = m.tenant_id AND lower(s.status) = 'active'
JOIN classroom_enrollments e ON e.id = m.enrollment_id AND e.learner_id = l.id
                            AND e.school_support_epoch = m.enrollment_epoch AND e.removed_at IS NULL
JOIN classrooms cl ON cl.id = e.classroom_id AND cl.tenant_id = m.tenant_id AND cl.school_id = m.school_id
JOIN staff_assignments sa ON sa.id = m.staff_assignment_id AND sa.user_id = m.staff_user_id
                          AND sa.school_id = m.school_id AND sa.removed_at IS NULL
                          AND sa.assigned_at = m.staff_assigned_at
JOIN users u ON u.id = m.staff_user_id AND u.tenant_id = m.tenant_id AND u.deactivated_at IS NULL
WHERE m.revoked_at IS NULL
  AND m.role = CASE
    WHEN upper(trim(sa.role_at_school)) IN ('THERAPIST', 'SCHOOL_THERAPIST', 'SPEECH_LANGUAGE_PATHOLOGIST', 'OCCUPATIONAL_THERAPIST', 'PHYSICAL_THERAPIST')
         AND upper(u.role::text) = 'THERAPIST' THEN 'therapist'
    WHEN upper(trim(sa.role_at_school)) IN ('AIDE', 'CLASSROOM_AIDE', 'PARAPROFESSIONAL')
         AND upper(u.role::text) IN ('CAREGIVER', 'TEACHER') THEN 'aide'
    WHEN upper(trim(sa.role_at_school)) IN ('INTERVENTION', 'INTERVENTIONIST', 'LEARNING_SPECIALIST')
         AND upper(u.role::text) IN ('TEACHER', 'THERAPIST') THEN 'intervention'
  END;
--> statement-breakpoint
-- A replacement employment or classroom grant can create a new assignment. It cannot reopen the
-- old grant's private report merely because the new grant belongs to the same account.
ALTER TABLE prelearner_requests
  ADD COLUMN school_support_membership_id uuid REFERENCES school_support_memberships(id),
  ADD CONSTRAINT prelearner_request_school_grant CHECK (
    (role IN ('support', 'therapist')) = (school_support_membership_id IS NOT NULL)
  );
--> statement-breakpoint
CREATE FUNCTION bind_prelearner_school_grant() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE linked uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.school_support_membership_id IS DISTINCT FROM OLD.school_support_membership_id
      OR NEW.respondent_id IS DISTINCT FROM OLD.respondent_id
      OR NEW.cycle_id IS DISTINCT FROM OLD.cycle_id OR NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Assessment assignment identity is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.role IN ('support','therapist') THEN
    SELECT team.membership_id INTO STRICT linked
    FROM prelearner_cycles c
    JOIN prelearner_school_team_current team
      ON team.tenant_id=c.tenant_id AND team.learner_id=c.learner_id
    WHERE c.id=NEW.cycle_id AND c.source='district' AND c.archived_at IS NULL
      AND team.person_id=NEW.respondent_id AND team.respondent_role=NEW.role FOR SHARE;
    IF NEW.school_support_membership_id IS NOT NULL AND NEW.school_support_membership_id <> linked THEN
      RAISE EXCEPTION 'A current school assignment is required' USING ERRCODE = '23514';
    END IF;
    NEW.school_support_membership_id := linked;
  END IF;
  RETURN NEW;
EXCEPTION WHEN NO_DATA_FOUND OR TOO_MANY_ROWS THEN
  RAISE EXCEPTION 'A current school assignment is required' USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
CREATE TRIGGER prelearner_bind_school_grant
BEFORE INSERT OR UPDATE OF school_support_membership_id, respondent_id, cycle_id, role
ON prelearner_requests FOR EACH ROW EXECUTE FUNCTION bind_prelearner_school_grant();
