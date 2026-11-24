CREATE TABLE verified_parent_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  source varchar(16) NOT NULL CONSTRAINT verified_parent_source_chk CHECK (source IN ('family','district')),
  authority_basis varchar(32) NOT NULL CONSTRAINT verified_parent_basis_chk CHECK (authority_basis IN ('family_onboarding','district_roster_confirmation','verified_parent_promotion','legacy_owner_backfill')),
  status varchar(16) NOT NULL DEFAULT 'active' CONSTRAINT verified_parent_status_chk CHECK (status IN ('active','removed')),
  revision integer NOT NULL DEFAULT 1 CONSTRAINT verified_parent_revision_chk CHECK (revision > 0),
  verified_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES users(id),
  removed_at timestamptz,
  removed_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verified_parent_scope UNIQUE (id,tenant_id,learner_id,source)
);
--> statement-breakpoint
CREATE UNIQUE INDEX verified_parent_one_active ON verified_parent_memberships (tenant_id,learner_id,user_id,source) WHERE status = 'active';
--> statement-breakpoint
CREATE INDEX verified_parent_user_idx ON verified_parent_memberships (tenant_id,user_id,status);
--> statement-breakpoint
CREATE TABLE district_guardian_roster_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  school_id uuid NOT NULL,
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  guardian_email varchar(320) NOT NULL,
  guardian_user_id uuid REFERENCES users(id),
  standing varchar(20) NOT NULL DEFAULT 'verified' CONSTRAINT district_guardian_roster_standing_chk CHECK (standing IN ('verified','pending','withdrawn','declined','expired')),
  roster_revision varchar(64) NOT NULL,
  source_system varchar(64) NOT NULL DEFAULT 'sis_roster',
  issued_at timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz NOT NULL,
  imported_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT district_guardian_roster_school_fk FOREIGN KEY (school_id,tenant_id) REFERENCES schools(id,tenant_id),
  CONSTRAINT district_guardian_roster_window_chk CHECK (valid_until > issued_at)
);
--> statement-breakpoint
CREATE INDEX district_guardian_roster_lookup_idx ON district_guardian_roster_contacts (tenant_id,learner_id,guardian_email);
--> statement-breakpoint
CREATE TABLE adult_guardian_contact_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  school_id uuid NOT NULL,
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES classroom_enrollments(id),
  requested_by uuid NOT NULL REFERENCES users(id),
  recipient_email varchar(320) NOT NULL,
  recipient_label varchar(160) NOT NULL,
  token_hash varchar(128) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending' CONSTRAINT adult_guardian_req_status_chk CHECK (status IN ('pending','accepted','declined','withdrawn','expired')),
  parent_decision varchar(32) CONSTRAINT adult_guardian_req_parent_decision_chk CHECK (parent_decision IS NULL OR parent_decision IN ('offered_by_current_parent','declined_by_current_parent')),
  decided_by uuid REFERENCES users(id),
  decided_at timestamptz,
  revision integer NOT NULL DEFAULT 1 CONSTRAINT adult_guardian_req_revision_chk CHECK (revision > 0),
  operation_id varchar(96) NOT NULL,
  deliveries jsonb NOT NULL DEFAULT '[]'::jsonb,
  replacement_requested boolean NOT NULL DEFAULT false,
  accepted_user_id uuid REFERENCES users(id),
  membership_id uuid REFERENCES verified_parent_memberships(id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT adult_guardian_req_school_fk FOREIGN KEY (school_id,tenant_id) REFERENCES schools(id,tenant_id),
  CONSTRAINT adult_guardian_req_operation_uq UNIQUE (tenant_id,learner_id,requested_by,operation_id)
);
--> statement-breakpoint
CREATE INDEX adult_guardian_req_token_idx ON adult_guardian_contact_requests (token_hash);
--> statement-breakpoint
CREATE INDEX adult_guardian_req_learner_idx ON adult_guardian_contact_requests (tenant_id,learner_id,status);
--> statement-breakpoint
CREATE TABLE adult_journey_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  source varchar(16) NOT NULL CONSTRAINT adult_journey_member_source_chk CHECK (source IN ('family','district')),
  user_id uuid NOT NULL REFERENCES users(id),
  role varchar(20) NOT NULL CONSTRAINT adult_journey_member_role_chk CHECK (role IN ('second','teacher','caregiver','therapist')),
  origin_label varchar(160) NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY[]::text[],
  duration_id varchar(32) NOT NULL DEFAULT 'ongoing',
  status varchar(16) NOT NULL DEFAULT 'active' CONSTRAINT adult_journey_member_status_chk CHECK (status IN ('active','removed')),
  revision integer NOT NULL DEFAULT 1 CONSTRAINT adult_journey_member_revision_chk CHECK (revision > 0),
  granted_by uuid NOT NULL REFERENCES users(id),
  co_parent_proof varchar(32) CONSTRAINT adult_journey_member_proof_chk CHECK (co_parent_proof IS NULL OR co_parent_proof IN ('ordinary-offer','proof-requested','independently-verified')),
  stop_requested_at timestamptz,
  stop_requested_by uuid REFERENCES users(id),
  removed_at timestamptz,
  removed_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX adult_journey_member_one_active ON adult_journey_memberships (tenant_id,learner_id,source,user_id,role) WHERE status = 'active';
--> statement-breakpoint
CREATE INDEX adult_journey_member_user_idx ON adult_journey_memberships (tenant_id,user_id,status);
--> statement-breakpoint
CREATE TABLE adult_journey_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  source varchar(16) NOT NULL CONSTRAINT adult_journey_inv_source_chk CHECK (source IN ('family','district')),
  flow varchar(24) NOT NULL CONSTRAINT adult_journey_inv_flow_chk CHECK (flow IN ('parent-teacher','parent-second','parent-caregiver','parent-therapist')),
  issuer_user_id uuid NOT NULL REFERENCES users(id),
  recipient_email varchar(320) NOT NULL,
  recipient_label varchar(160) NOT NULL,
  token_hash varchar(128) NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY[]::text[],
  duration_id varchar(32) NOT NULL DEFAULT 'ongoing',
  status varchar(20) NOT NULL DEFAULT 'pending' CONSTRAINT adult_journey_inv_status_chk CHECK (status IN ('pending','accepted','declined','withdrawn','expired')),
  revision integer NOT NULL DEFAULT 1 CONSTRAINT adult_journey_inv_revision_chk CHECK (revision > 0),
  operation_id varchar(96) NOT NULL,
  deliveries jsonb NOT NULL DEFAULT '[]'::jsonb,
  replacement_requested boolean NOT NULL DEFAULT false,
  accepted_user_id uuid REFERENCES users(id),
  membership_id uuid REFERENCES adult_journey_memberships(id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT adult_journey_inv_operation_uq UNIQUE (tenant_id,learner_id,source,operation_id)
);
--> statement-breakpoint
CREATE INDEX adult_journey_inv_token_idx ON adult_journey_invitations (token_hash);
--> statement-breakpoint
CREATE INDEX adult_journey_inv_learner_idx ON adult_journey_invitations (tenant_id,learner_id,source,status);
--> statement-breakpoint
CREATE TABLE family_onboarding_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  user_id uuid NOT NULL REFERENCES users(id),
  learner_name varchar(120) NOT NULL,
  learner_id uuid REFERENCES learners(id) ON DELETE SET NULL,
  declared_authorized boolean NOT NULL DEFAULT false,
  status varchar(24) NOT NULL DEFAULT 'ready' CONSTRAINT family_onboarding_status_chk CHECK (status IN ('verification-pending','correction-needed','ready')),
  message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX family_onboarding_user_idx ON family_onboarding_requests (tenant_id,user_id,created_at);
--> statement-breakpoint
CREATE TABLE adult_personal_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  email_alerts boolean NOT NULL DEFAULT true,
  push_alerts boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1 CONSTRAINT adult_personal_settings_revision_chk CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE household_ownership_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  household_owner_id uuid NOT NULL REFERENCES users(id),
  kind varchar(16) NOT NULL CONSTRAINT household_ownership_kind_chk CHECK (kind IN ('transfer','closure')),
  proposed_successor_id uuid REFERENCES users(id),
  affected_learner_ids uuid[] NOT NULL,
  successor_verified_all_learners boolean NOT NULL DEFAULT false,
  status varchar(16) NOT NULL DEFAULT 'pending' CONSTRAINT household_ownership_status_chk CHECK (status IN ('pending','approved','declined','canceled')),
  revision integer NOT NULL DEFAULT 1 CONSTRAINT household_ownership_revision_chk CHECK (revision > 0),
  reviewer_user_id uuid REFERENCES users(id),
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT household_ownership_successor_chk CHECK ((kind = 'transfer' AND proposed_successor_id IS NOT NULL) OR (kind = 'closure' AND proposed_successor_id IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX household_ownership_one_pending ON household_ownership_cases (tenant_id,household_owner_id) WHERE status = 'pending';
--> statement-breakpoint
CREATE INDEX household_ownership_owner_idx ON household_ownership_cases (tenant_id,household_owner_id,created_at);
--> statement-breakpoint
CREATE TABLE adult_journey_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid REFERENCES learners(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(id),
  target_type varchar(32) NOT NULL,
  target_id uuid NOT NULL,
  operation varchar(48) NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX adult_journey_audit_target_idx ON adult_journey_audit (tenant_id,target_type,target_id,created_at);
--> statement-breakpoint
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'verified_parent_memberships',
    'district_guardian_roster_contacts',
    'adult_guardian_contact_requests',
    'adult_journey_memberships',
    'adult_journey_invitations',
    'family_onboarding_requests',
    'adult_personal_settings',
    'household_ownership_cases',
    'adult_journey_audit'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', tbl);
    IF to_regprocedure('public.aivo_check_privacy_fence()') IS NOT NULL THEN
      EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()', tbl);
    END IF;
  END LOOP;
END $$;
