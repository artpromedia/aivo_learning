-- Training-source cards, rights evidence and the signed approval registry
-- (CC-11). Extends the 0214 training-data governance domain ADDITIVELY:
--
--   * training_source_cards — one row per (source_id, version, evidence
--     digest): the machine-verifiable rights record (authority, exact
--     edition, jurisdiction path, retrieval evidence, verbatim licence
--     snapshot digest, tri-state rights facts, privacy, third-party
--     exclusions, automation suggestion) with its derived registry state.
--     Same source+version with NEW bytes/terms ⇒ a new revision; the old
--     one is superseded and review re-opens. Identical evidence ⇒ the
--     unique index makes the import idempotent.
--   * training_source_card_decisions — APPEND-ONLY signed decision events
--     (classify / revoke). A trigger refuses UPDATE and DELETE.
--   * training_campaigns.contains_revoked_source — revocation propagates
--     from cards through 0214 tombstones/manifests to the models trained
--     on them.
--   * training_source_cards_facts_immutable — BEFORE UPDATE guard: the card
--     FACTS (source_id, version, revision, level, parent, evidence_digest,
--     card_digest, card, suggested_classification, discovered_by,
--     imported_by, imported_at) can never change in place. New evidence is a
--     NEW revision (import supersedes); only the derived registry columns
--     (state, classification, training_eligible, revoked_at, superseded_by,
--     updated_at) are writable. A decision therefore always binds to the
--     facts that are still on the row.
--   * training_source_card_ineligibility(card, at) — the LIVE eligibility
--     rule, evaluated at `at` from the append-only events and the card's
--     terms, never from the frozen state columns alone: unrevoked; the
--     declared parent (parent_source_id[@parent_version]) resolves to
--     exactly one current card (a card whose hierarchy is unresolved can
--     never be eligible — narrowest-wins cannot be evaluated against a
--     parent nobody has imported); terms effective (termsEffectiveFrom <=
--     at, termsEffectiveUntil >= at); the latest UNEXPIRED classify event
--     bound to the current card digest is TRAINING_CANDIDATE; and that run
--     carries >= 2 distinct authorized reviewers; and every ANCESTOR passes
--     the same rule (recursively, depth-bounded) — so a read of one card can
--     never disagree with the gate about its chain. A grant recorded inside
--     the terms window lapses the moment the terms or the decision expire
--     (mirrors derived_state/_effective + hierarchy_blockers in
--     aivo_ml.corpus.source_cards and the TS twin). Descendant exclusions
--     are per registration (license_snapshot.excludedSourceIds) and are
--     judged by the gate, not by this per-card function.
--   * training_source_card_manifest_gate — BEFORE INSERT on
--     training_dataset_manifest_sources: an EXTERNAL-class training source
--     (open_license / commercial_grant / synchronized_curriculum) cannot
--     enter a manifest unless (a) it is BOUND to the card it names — same
--     provenance.url as the card's sourceUrl/assetUrl, same licence-snapshot
--     digest, same retrieval content digest — so an uncarded corpus cannot
--     launder itself through somebody else's decided card; (b) the card and
--     every ancestor is live-eligible at now(); (c) every known descendant
--     is live-eligible or explicitly excluded (license_snapshot
--     .excludedSourceIds). Descendants are EDITION-EXACT: a child naming a
--     parent_version belongs to that edition only; a child naming none is
--     claimed by every edition (conservative). The gate lives in the
--     database so no build route can bypass it. repository_owned /
--     synthetic / learner_interaction keep their existing evidence paths
--     (DATA_RIGHTS_PLAN §2).
CREATE TABLE IF NOT EXISTS "training_source_cards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" varchar(64) NOT NULL,
  "version" varchar(128) NOT NULL,
  "revision" integer DEFAULT 1 NOT NULL,
  "level" varchar(16) NOT NULL,
  "parent_source_id" varchar(64),
  "parent_version" varchar(128),
  "evidence_digest" char(71) NOT NULL,
  "card_digest" char(71) NOT NULL,
  "card" jsonb NOT NULL,
  "suggested_classification" varchar(32) NOT NULL,
  "classification" varchar(32),
  "state" varchar(24) DEFAULT 'awaiting_review' NOT NULL,
  "training_eligible" boolean DEFAULT false NOT NULL,
  "discovered_by" varchar(160) NOT NULL,
  "imported_by" uuid NOT NULL REFERENCES "users"("id"),
  "imported_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_at" timestamp with time zone,
  "superseded_by" uuid REFERENCES "training_source_cards"("id"),
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "training_source_cards_level_ck"
    CHECK ("level" IN ('collection', 'document', 'page_or_item', 'embedded_asset')),
  CONSTRAINT "training_source_cards_state_ck"
    CHECK ("state" IN ('awaiting_review', 'pending_second_approval', 'decided', 'superseded', 'revoked')),
  CONSTRAINT "training_source_cards_classification_ck"
    CHECK ("classification" IS NULL OR "classification" IN
      ('TRAINING_CANDIDATE', 'REFERENCE_OR_RAG_ONLY', 'KT_POLICY_RESEARCH_CANDIDATE',
       'EVALUATION_ONLY', 'HOLD_RIGHTS_UNCLEAR', 'REJECTED')),
  CONSTRAINT "training_source_cards_suggested_ck"
    CHECK ("suggested_classification" IN
      ('TRAINING_CANDIDATE', 'REFERENCE_OR_RAG_ONLY', 'KT_POLICY_RESEARCH_CANDIDATE',
       'EVALUATION_ONLY', 'HOLD_RIGHTS_UNCLEAR', 'REJECTED')),
  -- Eligibility is derivable ONLY from a decided TRAINING_CANDIDATE row.
  CONSTRAINT "training_source_cards_eligible_ck"
    CHECK (NOT "training_eligible"
           OR ("classification" = 'TRAINING_CANDIDATE' AND "state" = 'decided' AND "revoked_at" IS NULL)),
  CONSTRAINT "training_source_cards_parent_ck"
    CHECK ("parent_source_id" IS NULL OR "parent_source_id" <> "source_id"),
  CONSTRAINT "training_source_cards_collection_root_ck"
    CHECK ("level" <> 'collection' OR "parent_source_id" IS NULL)
);
--> statement-breakpoint
-- Idempotent import key: same source, same version, same evidence ⇒ same row.
CREATE UNIQUE INDEX IF NOT EXISTS "training_source_cards_identity_uq"
  ON "training_source_cards" ("source_id", "version", "evidence_digest");
--> statement-breakpoint
-- Exactly one CURRENT (non-superseded) revision per (source_id, version).
CREATE UNIQUE INDEX IF NOT EXISTS "training_source_cards_current_uq"
  ON "training_source_cards" ("source_id", "version") WHERE "state" <> 'superseded';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_source_cards_state_idx"
  ON "training_source_cards" ("state", "classification");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_source_cards_parent_idx"
  ON "training_source_cards" ("parent_source_id");
--> statement-breakpoint
-- Card facts are evidence: immutable in place. New bytes/terms are a NEW
-- revision; a decision binds to facts that can never be edited under it.
CREATE OR REPLACE FUNCTION "training_source_cards_facts_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.source_id IS DISTINCT FROM OLD.source_id
     OR NEW.version IS DISTINCT FROM OLD.version
     OR NEW.revision IS DISTINCT FROM OLD.revision
     OR NEW.level IS DISTINCT FROM OLD.level
     OR NEW.parent_source_id IS DISTINCT FROM OLD.parent_source_id
     OR NEW.parent_version IS DISTINCT FROM OLD.parent_version
     OR NEW.evidence_digest IS DISTINCT FROM OLD.evidence_digest
     OR NEW.card_digest IS DISTINCT FROM OLD.card_digest
     OR NEW.card IS DISTINCT FROM OLD.card
     OR NEW.suggested_classification IS DISTINCT FROM OLD.suggested_classification
     OR NEW.discovered_by IS DISTINCT FROM OLD.discovered_by
     OR NEW.imported_by IS DISTINCT FROM OLD.imported_by
     OR NEW.imported_at IS DISTINCT FROM OLD.imported_at THEN
    RAISE EXCEPTION 'training_source_cards facts are immutable (card %@% revision %): import a new revision instead',
      OLD.source_id, OLD.version, OLD.revision
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "training_source_cards_facts_immutable_trg" ON "training_source_cards";
--> statement-breakpoint
CREATE TRIGGER "training_source_cards_facts_immutable_trg"
  BEFORE UPDATE ON "training_source_cards"
  FOR EACH ROW EXECUTE FUNCTION "training_source_cards_facts_immutable"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_source_card_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "card_id" uuid NOT NULL REFERENCES "training_source_cards"("id") ON DELETE CASCADE,
  "event_id" varchar(128) NOT NULL,
  "kind" varchar(16) NOT NULL,
  "classification" varchar(32),
  "card_digest_seen" char(71) NOT NULL,
  "decided_by" uuid NOT NULL REFERENCES "users"("id"),
  "decided_by_role" varchar(32) NOT NULL,
  "decided_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone,
  "rationale" text NOT NULL,
  "signature" jsonb NOT NULL,
  "event" jsonb NOT NULL,
  CONSTRAINT "training_source_card_decisions_kind_ck"
    CHECK ("kind" IN ('classify', 'revoke')),
  CONSTRAINT "training_source_card_decisions_classification_ck"
    CHECK (("kind" = 'revoke' AND "classification" IS NULL)
           OR ("kind" = 'classify' AND "classification" IN
             ('TRAINING_CANDIDATE', 'REFERENCE_OR_RAG_ONLY', 'KT_POLICY_RESEARCH_CANDIDATE',
              'EVALUATION_ONLY', 'HOLD_RIGHTS_UNCLEAR', 'REJECTED'))),
  CONSTRAINT "training_source_card_decisions_rationale_ck"
    CHECK (length(btrim("rationale")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_source_card_decisions_event_uq"
  ON "training_source_card_decisions" ("event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_source_card_decisions_card_idx"
  ON "training_source_card_decisions" ("card_id", "decided_at");
--> statement-breakpoint
-- Append-only: a decision is evidence; corrections are NEW events.
CREATE OR REPLACE FUNCTION "training_source_card_decisions_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'training_source_card_decisions is append-only (attempted %)', TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "training_source_card_decisions_append_only_trg"
  ON "training_source_card_decisions";
--> statement-breakpoint
CREATE TRIGGER "training_source_card_decisions_append_only_trg"
  BEFORE UPDATE OR DELETE ON "training_source_card_decisions"
  FOR EACH ROW EXECUTE FUNCTION "training_source_card_decisions_append_only"();
--> statement-breakpoint
ALTER TABLE "training_campaigns"
  ADD COLUMN IF NOT EXISTS "contains_revoked_source" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Live eligibility: NULL when the card (and its whole ancestor chain) may
-- enter a training manifest at p_at, otherwise the first reason it may not.
-- Evaluated from the events and the terms every time — the frozen state
-- columns are a necessary, never a sufficient, condition. p_depth bounds
-- the ancestor recursion (callers pass two arguments).
CREATE OR REPLACE FUNCTION "training_source_card_ineligibility"(
  p_card_id uuid, p_at timestamptz, p_depth integer DEFAULT 0)
RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE
  r record;
  v_today date;
  v_latest_cls text;
  v_run_after timestamptz;
  v_approvals integer;
  v_parents integer;
  v_parent_id uuid;
  v_parent_reason text;
BEGIN
  SELECT c.state, c.classification, c.training_eligible, c.revoked_at, c.card_digest,
         c.parent_source_id, c.parent_version,
         c.card->'licence'->>'termsEffectiveFrom'  AS eff_from,
         c.card->'licence'->>'termsEffectiveUntil' AS eff_until
    INTO r
    FROM training_source_cards c
   WHERE c.id = p_card_id;
  IF NOT FOUND THEN
    RETURN 'missing';
  END IF;
  IF r.state = 'superseded' THEN
    RETURN 'superseded';
  END IF;
  IF r.revoked_at IS NOT NULL OR r.state = 'revoked' THEN
    RETURN 'revoked';
  END IF;
  IF EXISTS (SELECT 1 FROM training_source_card_decisions d
              WHERE d.card_id = p_card_id AND d.kind = 'revoke') THEN
    RETURN 'revoked';
  END IF;
  -- Hierarchy must be RESOLVED: the declared parent is exactly one current
  -- card (at the declared edition when one is named). Never imported ⇒
  -- missing; several current editions and no parent_version ⇒ ambiguous.
  -- Either way narrowest-wins cannot be evaluated: fail closed.
  IF r.parent_source_id IS NOT NULL THEN
    SELECT count(*) INTO v_parents
      FROM training_source_cards p
     WHERE p.source_id = r.parent_source_id
       AND (r.parent_version IS NULL OR p.version = r.parent_version)
       AND p.state <> 'superseded';
    IF v_parents = 0 THEN
      RETURN 'parent-missing:' || r.parent_source_id
             || CASE WHEN r.parent_version IS NULL THEN '' ELSE '@' || r.parent_version END;
    ELSIF v_parents > 1 THEN
      RETURN 'parent-ambiguous:' || r.parent_source_id;
    END IF;
  END IF;
  IF NOT (r.training_eligible AND r.state = 'decided'
          AND r.classification = 'TRAINING_CANDIDATE') THEN
    RETURN 'recorded-state:' || r.state || ':' || coalesce(r.classification, 'undecided');
  END IF;
  -- Terms window (dates are UTC calendar days, like card_issues()).
  v_today := (p_at AT TIME ZONE 'UTC')::date;
  IF r.eff_from IS NOT NULL AND r.eff_from ~ '^\d{4}-\d{2}-\d{2}$'
     AND r.eff_from::date > v_today THEN
    RETURN 'terms-not-yet-effective:' || r.eff_from;
  END IF;
  IF r.eff_until IS NOT NULL AND (r.eff_until !~ '^\d{4}-\d{2}-\d{2}$'
                                  OR r.eff_until::date < v_today) THEN
    RETURN 'terms-expired:' || r.eff_until;
  END IF;
  -- Effective classify events: bound to the CURRENT card digest and not
  -- expired at p_at. The latest one decides; a TRAINING_CANDIDATE run needs
  -- two distinct authorized reviewers since the last non-TC event.
  SELECT d.classification
    INTO v_latest_cls
    FROM training_source_card_decisions d
   WHERE d.card_id = p_card_id AND d.kind = 'classify'
     AND d.card_digest_seen = r.card_digest
     AND (d.expires_at IS NULL OR d.expires_at >= p_at)
   ORDER BY d.decided_at DESC, d.id DESC
   LIMIT 1;
  IF v_latest_cls IS NULL THEN
    RETURN 'no-effective-decision';
  END IF;
  IF v_latest_cls <> 'TRAINING_CANDIDATE' THEN
    RETURN 'latest-decision:' || v_latest_cls;
  END IF;
  SELECT max(d.decided_at)
    INTO v_run_after
    FROM training_source_card_decisions d
   WHERE d.card_id = p_card_id AND d.kind = 'classify'
     AND d.card_digest_seen = r.card_digest
     AND (d.expires_at IS NULL OR d.expires_at >= p_at)
     AND d.classification <> 'TRAINING_CANDIDATE';
  SELECT count(DISTINCT d.decided_by)
    INTO v_approvals
    FROM training_source_card_decisions d
   WHERE d.card_id = p_card_id AND d.kind = 'classify'
     AND d.card_digest_seen = r.card_digest
     AND (d.expires_at IS NULL OR d.expires_at >= p_at)
     AND d.classification = 'TRAINING_CANDIDATE'
     AND (v_run_after IS NULL OR d.decided_at > v_run_after)
     AND d.decided_by_role IN ('legal-compliance', 'platform-admin');
  IF v_approvals < 2 THEN
    RETURN 'approvals:' || v_approvals || '-of-2';
  END IF;
  -- Every ancestor must pass the same rule: an undecided, lapsed or revoked
  -- parent makes the child ineligible, in the read exactly as at the gate.
  IF r.parent_source_id IS NOT NULL THEN
    IF p_depth >= 16 THEN
      RETURN 'hierarchy-too-deep';
    END IF;
    SELECT p.id INTO v_parent_id
      FROM training_source_cards p
     WHERE p.source_id = r.parent_source_id
       AND (r.parent_version IS NULL OR p.version = r.parent_version)
       AND p.state <> 'superseded';
    v_parent_reason := training_source_card_ineligibility(v_parent_id, p_at, p_depth + 1);
    IF v_parent_reason IS NOT NULL THEN
      RETURN 'ancestor:' || r.parent_source_id || ':' || v_parent_reason;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- Manifest gate: an external-class source needs a fully eligible card chain
-- that it is BOUND to, evaluated live at now().
CREATE OR REPLACE FUNCTION "training_source_card_manifest_gate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_class text;
  v_key text;
  v_card_source text;
  v_card_version text;
  v_prov jsonb;
  v_lic jsonb;
  v_snapshot jsonb;
  v_card jsonb;
  v_self_count integer;
  v_bad_chain text;
  v_bad_descendant text;
  v_url text;
  v_text_sha text;
  v_content_sha text;
BEGIN
  SELECT source_class, source_key, provenance, license_snapshot,
         provenance->>'sourceCardId', provenance->>'sourceCardVersion'
    INTO v_class, v_key, v_prov, v_lic, v_card_source, v_card_version
    FROM training_sources WHERE id = NEW.source_id;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'source-card-gate: unknown training source %', NEW.source_id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF v_class NOT IN ('open_license', 'commercial_grant', 'synchronized_curriculum') THEN
    RETURN NEW;
  END IF;
  IF v_card_source IS NULL OR v_card_version IS NULL THEN
    RAISE EXCEPTION 'source-card-gate: external source % (class %) names no provenance.sourceCardId/sourceCardVersion — no card, no manifest',
      v_key, v_class USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- The current revision of the named card (exactly one).
  SELECT count(*), max(c.card::text)::jsonb
    INTO v_self_count, v_card
    FROM training_source_cards c
   WHERE c.source_id = v_card_source AND c.version = v_card_version
     AND c.state <> 'superseded';
  IF v_self_count <> 1 THEN
    RAISE EXCEPTION 'source-card-gate: source % has no current card %@% (found %)',
      v_key, v_card_source, v_card_version, v_self_count
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Binding: the registration must describe the SAME source the card does.
  -- Naming somebody else's decided card is not evidence.
  v_url := v_prov->>'url';
  IF v_url IS NULL OR (v_url IS DISTINCT FROM v_card->>'sourceUrl'
                       AND v_url IS DISTINCT FROM v_card->>'assetUrl') THEN
    RAISE EXCEPTION 'source-card-gate: card %@% does not describe source %: provenance.url % is neither the card sourceUrl nor assetUrl',
      v_card_source, v_card_version, v_key, coalesce(v_url, '<missing>')
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  v_text_sha := lower(regexp_replace(coalesce(v_lic->>'textSha256', ''), '^sha256:', ''));
  IF v_text_sha = '' OR v_text_sha IS DISTINCT FROM lower(v_card->'licence'->'snapshot'->>'sha256') THEN
    RAISE EXCEPTION 'source-card-gate: card %@% does not describe source %: licenseSnapshot.textSha256 does not match the card licence snapshot digest',
      v_card_source, v_card_version, v_key
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  v_content_sha := lower(regexp_replace(coalesce(v_prov->>'contentSha256', ''), '^sha256:', ''));
  IF v_content_sha = '' OR v_content_sha IS DISTINCT FROM lower(v_card->'retrievalEvidence'->>'contentSha256') THEN
    RAISE EXCEPTION 'source-card-gate: card %@% does not describe source %: provenance.contentSha256 does not match the card retrieval evidence',
      v_card_source, v_card_version, v_key
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Walk the card and its ancestors (current revisions only), LIVE at now().
  WITH RECURSIVE chain AS (
    SELECT c.id, c.source_id, c.version, c.parent_source_id, c.parent_version, c.state,
           c.classification, 0 AS depth
      FROM training_source_cards c
     WHERE c.source_id = v_card_source AND c.version = v_card_version
       AND c.state <> 'superseded'
    UNION ALL
    SELECT p.id, p.source_id, p.version, p.parent_source_id, p.parent_version, p.state,
           p.classification, ch.depth + 1
      FROM training_source_cards p
      JOIN chain ch ON p.source_id = ch.parent_source_id
                   AND (ch.parent_version IS NULL OR p.version = ch.parent_version)
     WHERE p.state <> 'superseded' AND ch.depth < 16
  )
  SELECT string_agg(source_id || ':' || state || ':' || coalesce(classification, 'undecided')
                    || ':' || reason, ',')
    INTO v_bad_chain
    FROM (SELECT ch.*, training_source_card_ineligibility(ch.id, now()) AS reason FROM chain ch) x
   WHERE reason IS NOT NULL;
  IF v_bad_chain IS NOT NULL THEN
    RAISE EXCEPTION 'source-card-gate: source % is not training-eligible along its card chain [%]',
      v_key, v_bad_chain USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- A collection cannot launder an ineligible item: every current
  -- descendant OF THIS EDITION must be live-eligible or explicitly excluded
  -- by id (a child naming no parent_version is claimed by every edition).
  v_snapshot := coalesce(NEW.license_snapshot, '{}'::jsonb);
  WITH RECURSIVE down AS (
    SELECT c.id, c.source_id, c.version, c.state, c.classification, 1 AS depth
      FROM training_source_cards c
     WHERE c.parent_source_id = v_card_source
       AND (c.parent_version IS NULL OR c.parent_version = v_card_version)
       AND c.state <> 'superseded'
    UNION ALL
    SELECT d.id, d.source_id, d.version, d.state, d.classification, dn.depth + 1
      FROM training_source_cards d
      JOIN down dn ON d.parent_source_id = dn.source_id
                  AND (d.parent_version IS NULL OR d.parent_version = dn.version)
     WHERE d.state <> 'superseded' AND dn.depth < 16
  )
  SELECT string_agg(source_id || ':' || state || ':' || coalesce(classification, 'undecided'), ',')
    INTO v_bad_descendant
    FROM (SELECT dn.*, training_source_card_ineligibility(dn.id, now()) AS reason FROM down dn) x
   WHERE reason IS NOT NULL
     AND NOT (v_snapshot ? 'excludedSourceIds'
              AND (v_snapshot->'excludedSourceIds') ? source_id);
  IF v_bad_descendant IS NOT NULL THEN
    RAISE EXCEPTION 'source-card-gate: collection % cannot launder ineligible item(s) [%] — exclude them by id in license_snapshot.excludedSourceIds or decide them',
      v_key, v_bad_descendant USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "training_source_card_manifest_gate_trg"
  ON "training_dataset_manifest_sources";
--> statement-breakpoint
CREATE TRIGGER "training_source_card_manifest_gate_trg"
  BEFORE INSERT ON "training_dataset_manifest_sources"
  FOR EACH ROW EXECUTE FUNCTION "training_source_card_manifest_gate"();
