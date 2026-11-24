-- A roster import may reopen the same enrollment ID without changing enrolled_at.
ALTER TABLE classroom_enrollments ADD COLUMN school_support_epoch uuid NOT NULL DEFAULT gen_random_uuid();
--> statement-breakpoint
CREATE FUNCTION rotate_school_support_enrollment_epoch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL)
     OR OLD.classroom_id IS DISTINCT FROM NEW.classroom_id
     OR OLD.learner_id IS DISTINCT FROM NEW.learner_id THEN
    NEW.school_support_epoch := gen_random_uuid();
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER school_support_enrollment_epoch BEFORE UPDATE OF removed_at,classroom_id,learner_id ON classroom_enrollments
  FOR EACH ROW EXECUTE FUNCTION rotate_school_support_enrollment_epoch();
--> statement-breakpoint
CREATE TABLE school_support_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  school_id uuid NOT NULL,
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES classroom_enrollments(id),
  enrollment_epoch uuid NOT NULL DEFAULT gen_random_uuid(),
  staff_user_id uuid NOT NULL REFERENCES users(id),
  staff_assignment_id uuid NOT NULL REFERENCES staff_assignments(id),
  staff_assigned_at timestamp NOT NULL,
  role varchar(20) NOT NULL CONSTRAINT school_support_allowed_role CHECK (role IN ('therapist','aide','intervention')),
  instruction varchar(500),
  provisioned_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1 CONSTRAINT school_support_positive_revision CHECK (revision > 0),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES users(id),
  CONSTRAINT school_support_membership_scope UNIQUE (id,tenant_id,learner_id),
  CONSTRAINT school_support_school_tenant FOREIGN KEY (school_id,tenant_id) REFERENCES schools(id,tenant_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX school_support_one_active ON school_support_memberships (tenant_id,school_id,learner_id,staff_user_id) WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE INDEX school_support_assignee ON school_support_memberships (tenant_id,staff_user_id) WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE TABLE school_support_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  membership_id uuid NOT NULL,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL CONSTRAINT school_support_note_length CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  client_request_id varchar(96) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_support_note_operation UNIQUE (membership_id,author_id,client_request_id),
  CONSTRAINT school_support_note_scope FOREIGN KEY(membership_id,tenant_id,learner_id) REFERENCES school_support_memberships(id,tenant_id,learner_id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE school_support_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES users(id),
  operation varchar(24) NOT NULL CONSTRAINT school_support_audit_operation CHECK (operation IN ('provision','revoke','expire','record_note')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_support_audit_scope FOREIGN KEY(membership_id,tenant_id,learner_id) REFERENCES school_support_memberships(id,tenant_id,learner_id) ON DELETE CASCADE
);
--> statement-breakpoint
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['school_support_memberships','school_support_notes','school_support_audit'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',tbl);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',tbl);
    IF to_regprocedure('public.aivo_check_privacy_fence()') IS NOT NULL THEN
      EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',tbl);
    END IF;
  END LOOP;
END $$;
