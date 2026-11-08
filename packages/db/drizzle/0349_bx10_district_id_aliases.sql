-- 0349_bx10_district_id_aliases (BX10 phase 1 — one district id)
--
-- The NCES LEAID is the one canonical district id. Until now
-- `learners.district_id` (and the DISTRICT-scope `curriculum_assignments.scope_id`
-- that brain-svc compares to it verbatim, curriculum_resolver.py
-- filter_eligible_assignment_rows) carried three id families: NCES LEAIDs
-- ("4823640"), legacy identity-svc static ids ("HISD") and curriculum-svc
-- catalogue slugs ("tx-houston-isd").
--
-- 1. `district_id_aliases` — alias -> canonical LEAID, kind
--    nces | legacy_static | catalogue_slug, with its source. Seeded below
--    from the generated block (packages/db/scripts/build-district-id-aliases.mjs,
--    same rows as packages/db/data/nces/district-id-aliases.json; every LEAID
--    verified against the bundled NCES CCD 2023-24 directory). No FK to
--    nces_districts: that table is filled by an operator seed step
--    (db:seed:nces) that may not have run.
-- 2. `district_id_backfill_log` — one row per value this backfill changed
--    (outcome 'rewritten' or 'unverified_prefix_guess'), so the down
--    migration restores exactly what was changed.
-- 3. BACKFILL (decision: REWRITE, not read-time aliasing), in three tables
--    brain-svc / family-svc compare to learners.district_id verbatim:
--    * curriculum_assignments.scope_id (DISTRICT scope) and
--      school_calendars.scope_id (DISTRICT scope; calendar_resolution.py,
--      pacing.py, family-svc holiday-plans.ts): every non-canonical alias
--      becomes its LEAID. These ids were written explicitly by the admin who
--      published them. An assignment whose canonical twin is already live for
--      the same (tenant, scope, subject, version, start) is left untouched
--      (curriculum_assignments_live_exact_uq would refuse it); the twin
--      already serves those learners. Calendars have no such constraint.
--    * learners.district_id:
--        - catalogue_slug ids (explicit picks from the curriculum catalogue)
--          become their LEAID;
--        - legacy_static ids ("HISD", "SPPS-MN", ...) were NOT verified
--          district facts: the pre-BX10 identity-svc wrote them as a guess
--          from the ZIP's 3-digit prefix whenever the ZIP missed NCES (and
--          some guesses were wrong, e.g. prefix 551 -> MPS-MN although
--          551xx is Saint Paul). One becomes its LEAID ONLY when the
--          learner's own ZIP overlaps that LEA (EDGE GRF24, weight > 0),
--          directly as a ZCTA or through the ZIP->ZCTA crosswalk — the
--          generated legacy_static_zip_evidence block below, plus any seeded
--          zip_nces_district rows. Otherwise the guess is WITHDRAWN:
--          district_id and district_name are set to NULL and logged as
--          'unverified_prefix_guess'; the family picks at affiliation (FX10).
--    Count affected rows BEFORE applying on real data:
--      SELECT a.kind, count(*) FROM learners l
--        JOIN district_id_aliases a ON a.alias = l.district_id AND a.kind <> 'nces'
--       GROUP BY a.kind;
--      SELECT 'curriculum_assignments', a.kind, count(*) FROM curriculum_assignments ca
--        JOIN district_id_aliases a ON a.alias = ca.scope_id AND a.kind <> 'nces'
--       WHERE ca.scope_type = 'DISTRICT' GROUP BY a.kind
--      UNION ALL
--      SELECT 'school_calendars', a.kind, count(*) FROM school_calendars c
--        JOIN district_id_aliases a ON a.alias = c.scope_id AND a.kind <> 'nces'
--       WHERE c.scope_type = 'DISTRICT' GROUP BY a.kind;
--    (the legacy_static learner count splits into rewritten vs withdrawn only
--    against the evidence block, so read the split after applying):
--      SELECT table_name, alias_kind, outcome, count(*)
--        FROM district_id_backfill_log GROUP BY 1, 2, 3;

-- Older installations used a UUID FK to school_districts here. Keep that
-- reference intact, and populate the canonical column only from stored NCES
-- evidence. Refuse an unmapped affiliation instead of dropping or guessing it.
DO $legacy_district$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'learners'
      AND column_name = 'district_id' AND data_type = 'uuid'
  ) THEN
    IF to_regclass('public.school_districts') IS NULL THEN
      RAISE EXCEPTION '0349: UUID district IDs require the legacy school_districts directory';
    END IF;
    IF EXISTS (
      SELECT 1 FROM learners l LEFT JOIN school_districts d ON d.id = l.district_id
      WHERE l.district_id IS NOT NULL AND (d.nces_id IS NULL OR d.nces_id !~ '^[0-9]{7}$')
    ) THEN
      RAISE EXCEPTION '0349: legacy district affiliation has no valid NCES ID; resolve its directory mapping before migrating';
    END IF;
    -- Conditional legacy DDL is not positive schema evidence on clean installs.
    EXECUTE format('ALTER TABLE %I RENAME COLUMN district_id TO legacy_school_district_id', 'learners');
    EXECUTE format('ALTER TABLE %I ADD COLUMN district_id varchar(100)', 'learners');
    UPDATE learners l SET district_id = d.nces_id
      FROM school_districts d WHERE d.id = l.legacy_school_district_id;
  END IF;
END
$legacy_district$;

CREATE TABLE IF NOT EXISTS "district_id_aliases" (
  "alias" varchar(100) PRIMARY KEY,
  "canonical_nces_id" varchar(16) NOT NULL,
  "kind" varchar(24) NOT NULL,
  "source" varchar(255) NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "district_id_aliases_kind_chk" CHECK ("kind" IN ('nces', 'legacy_static', 'catalogue_slug')),
  CONSTRAINT "district_id_aliases_leaid_chk" CHECK ("canonical_nces_id" ~ '^[0-9]{7}$'),
  CONSTRAINT "district_id_aliases_nces_self_chk" CHECK ("kind" <> 'nces' OR "alias" = "canonical_nces_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_district_id_aliases_canonical" ON "district_id_aliases" ("canonical_nces_id");
--> statement-breakpoint
-- BEGIN GENERATED district_id_aliases (packages/db/scripts/build-district-id-aliases.mjs)
INSERT INTO "district_id_aliases" ("alias", "canonical_nces_id", "kind", "source") VALUES
  ('0102370', '0102370', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0404970', '0404970', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0406330', '0406330', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0609850', '0609850', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0612330', '0612330', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0614550', '0614550', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0622500', '0622500', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0622710', '0622710', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0634320', '0634320', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0634410', '0634410', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0802910', '0802910', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0803360', '0803360', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0803450', '0803450', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('0804800', '0804800', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1100030', '1100030', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1200150', '1200150', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1200180', '1200180', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1200330', '1200330', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1200390', '1200390', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1200480', '1200480', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1200870', '1200870', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201050', '1201050', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201080', '1201080', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201230', '1201230', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201440', '1201440', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201470', '1201470', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201500', '1201500', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201530', '1201530', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201560', '1201560', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201590', '1201590', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201710', '1201710', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201740', '1201740', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1201920', '1201920', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1300120', '1300120', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1301230', '1301230', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1301290', '1301290', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1301740', '1301740', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1302220', '1302220', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1302280', '1302280', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1302550', '1302550', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1500030', '1500030', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('1709930', '1709930', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2102990', '2102990', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2200840', '2200840', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2400060', '2400060', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2400090', '2400090', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2400120', '2400120', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2400420', '2400420', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2400480', '2400480', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2400510', '2400510', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2601103', '2601103', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2721240', '2721240', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('2733840', '2733840', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3174820', '3174820', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3200060', '3200060', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3200480', '3200480', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3500060', '3500060', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3620580', '3620580', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3700011', '3700011', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3701500', '3701500', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3701920', '3701920', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3702970', '3702970', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('3704720', '3704720', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4218990', '4218990', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4501440', '4501440', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4502310', '4502310', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4502490', '4502490', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4700148', '4700148', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4702220', '4702220', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4703180', '4703180', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4703690', '4703690', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4807710', '4807710', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4808700', '4808700', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4808940', '4808940', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4815000', '4815000', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4816110', '4816110', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4816230', '4816230', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4818300', '4818300', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4819650', '4819650', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4819700', '4819700', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4820010', '4820010', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4820340', '4820340', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4823640', '4823640', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4823910', '4823910', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4825170', '4825170', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4825740', '4825740', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4827300', '4827300', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4832940', '4832940', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4833120', '4833120', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4834320', '4834320', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4835100', '4835100', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4838730', '4838730', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4840710', '4840710', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4900030', '4900030', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4900210', '4900210', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4900360', '4900360', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('4900420', '4900420', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5100840', '5100840', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5101260', '5101260', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5101890', '5101890', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5102250', '5102250', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5103130', '5103130', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5103840', '5103840', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5307710', '5307710', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5308700', '5308700', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('5509600', '5509600', 'nces', 'NCES CCD 2023-24 LEAID (canonical)'),
  ('CPS', '1709930', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json il-city-of-chicago-sd-299 leaid + CCD name'),
  ('DISD', '4816230', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json tx-dallas-isd leaid + CCD name'),
  ('FWISD', '4819700', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json tx-fort-worth-isd leaid + CCD name'),
  ('HISD', '4823640', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json tx-houston-isd leaid + CCD name'),
  ('LAUSD', '0622710', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json ca-los-angeles-unified leaid + CCD name'),
  ('MDCPS', '1200390', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json fl-miami-dade leaid + CCD name'),
  ('MPS-MN', '2721240', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; CCD 2023-24 directory: the only regular MN LEA named Minneapolis Public School District'),
  ('NYC-DOE', '3620580', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; CCD 2023-24 supervisory LEA (lea_type 3) over the 32 geographic districts; EDGE GRF24 assigns NYC ZCTAs (e.g. 10001, 10007) to it'),
  ('PUHSD', '0406330', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; CCD 2023-24 directory: the only AZ LEA named Phoenix Union High School District'),
  ('SAISD', '4838730', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; CCD 2023-24 directory: the only TX LEA named SAN ANTONIO ISD'),
  ('SDP', '4218990', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json pa-philadelphia-city-sd leaid + CCD name'),
  ('SDUSD', '0634320', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; top-districts.json ca-san-diego-unified leaid + CCD name'),
  ('SPPS-MN', '2733840', 'legacy_static', 'identity-svc MAJOR_DISTRICTS; CCD 2023-24 directory: the only MN LEA named Saint Paul Public Schools'),
  ('al-mobile-county', '0102370', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('az-mesa-unified-district-4235', '0404970', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ca-corona-norco-unified', '0609850', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ca-elk-grove-unified', '0612330', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ca-fresno-unified', '0614550', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ca-long-beach-unified', '0622500', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ca-los-angeles-unified', '0622710', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ca-san-diego-unified', '0634320', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ca-san-francisco-unified', '0634410', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('co-cherry-creek-school-district-no-5-in-the-county-of-arapah', '0802910', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('co-douglas-county-school-district-no-re-1', '0803450', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('co-jefferson-county-school-district-no-r-1', '0804800', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('co-school-district-no-1-in-the-county-of-denver-and-state-of-c', '0803360', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('dc-district-of-columbia-public-schools', '1100030', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-brevard', '1200150', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-broward', '1200180', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-collier', '1200330', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-duval', '1200480', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-hillsborough', '1200870', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-lake', '1201050', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-lee', '1201080', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-manatee', '1201230', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-miami-dade', '1200390', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-orange', '1201440', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-osceola', '1201470', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-palm-beach', '1201500', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-pasco', '1201530', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-pinellas', '1201560', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-polk', '1201590', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-seminole', '1201710', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-st-johns', '1201740', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('fl-volusia', '1201920', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ga-atlanta-public-schools', '1300120', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ga-clayton-county', '1301230', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ga-cobb-county', '1301290', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ga-dekalb-county', '1301740', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ga-forsyth-county', '1302220', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ga-fulton-county', '1302280', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ga-gwinnett-county', '1302550', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('hi-hawaii-department-of-education', '1500030', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('il-city-of-chicago-sd-299', '1709930', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ky-jefferson-county', '2102990', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('la-jefferson-parish', '2200840', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('md-anne-arundel-county-public-schools', '2400060', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('md-baltimore-city-public-schools', '2400090', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('md-baltimore-county-public-schools', '2400120', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('md-howard-county-public-schools', '2400420', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('md-montgomery-county-public-schools', '2400480', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('md-prince-george-s-county-public-schools', '2400510', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('mi-detroit-public-schools-community-district', '2601103', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('mn-stpaul-public-schools', '2733840', 'catalogue_slug', 'content-pack/us-ccss/catalogue.json: the one LEA overlapping all 13 catalogue zipCodes (EDGE GRF24)'),
  ('nc-charlotte-mecklenburg-schools', '3702970', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('nc-cumberland-county-schools', '3700011', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('nc-guilford-county-schools', '3701920', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('nc-wake-county-schools', '3704720', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('nc-winston-salem-forsyth-county-schools', '3701500', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ne-omaha-public-schools', '3174820', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('nm-albuquerque-public-schools', '3500060', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('nv-clark-county-school-district', '3200060', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('nv-washoe-county-school-district', '3200480', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('pa-philadelphia-city-sd', '4218990', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('sc-charleston-01', '4501440', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('sc-greenville-01', '4502310', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('sc-horry-01', '4502490', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tn-davidson-county', '4703180', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tn-knox-county', '4702220', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tn-memphis-shelby-county-schools', '4700148', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tn-rutherford-county', '4703690', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-aldine-isd', '4807710', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-arlington-isd', '4808700', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-austin-isd', '4808940', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-conroe-isd', '4815000', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-cypress-fairbanks-isd', '4816110', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-dallas-isd', '4816230', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-el-paso-isd', '4818300', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-fort-bend-isd', '4819650', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-fort-worth-isd', '4819700', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-frisco-isd', '4820010', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-garland-isd', '4820340', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-houston-isd', '4823640', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-humble-isd', '4823910', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-katy-isd', '4825170', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-klein-isd', '4825740', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-lewisville-isd', '4827300', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-north-east-isd', '4832940', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-northside-isd', '4833120', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-pasadena-isd', '4834320', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-plano-isd', '4835100', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('tx-socorro-isd', '4840710', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ut-alpine-district', '4900030', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ut-davis-district', '4900210', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ut-granite-district', '4900360', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('ut-jordan-district', '4900420', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('va-chesterfield-county-public-schools', '5100840', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('va-fairfax-county-public-schools', '5101260', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('va-henrico-county-public-schools', '5101890', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('va-loudoun-county-public-schools', '5102250', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('va-prince-william-county-public-schools', '5103130', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('va-virginia-beach-city-public-schools', '5103840', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('wa-seattle-school-district-no-1', '5307710', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json'),
  ('wa-tacoma-public-schools', '5308700', 'catalogue_slug', 'content-pack/us-ccss/catalogue.json: the one LEA overlapping all 13 catalogue zipCodes (EDGE GRF24)'),
  ('wi-milwaukee-school-district', '5509600', 'catalogue_slug', 'content-pack/sources/nces/top-districts.json')
ON CONFLICT ("alias") DO NOTHING;
-- END GENERATED district_id_aliases
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "district_id_backfill_log" (
  "id" bigserial PRIMARY KEY,
  "table_name" varchar(64) NOT NULL,
  "row_id" uuid NOT NULL,
  "previous_value" varchar(128) NOT NULL,
  "previous_name" varchar(255),
  "canonical_value" varchar(16) NOT NULL,
  "alias_kind" varchar(24) NOT NULL,
  "outcome" varchar(32) NOT NULL DEFAULT 'rewritten',
  "backfilled_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "district_id_backfill_log_outcome_chk" CHECK ("outcome" IN ('rewritten', 'unverified_prefix_guess'))
);
--> statement-breakpoint
-- learners (a): catalogue slugs, and legacy_static ids whose LEAID the
-- learner's own ZIP overlaps, become the canonical LEAID.
WITH "zip_evidence" ("zip", "leaid") AS (
-- BEGIN GENERATED legacy_static_zip_evidence (packages/db/scripts/build-district-id-aliases.mjs)
  VALUES
    ('10001', '3620580'), ('10002', '3620580'), ('10003', '3620580'), ('10004', '3620580'), ('10005', '3620580'), ('10006', '3620580'),
    ('10007', '3620580'), ('10008', '3620580'), ('10009', '3620580'), ('10010', '3620580'), ('10011', '3620580'), ('10012', '3620580'),
    ('10013', '3620580'), ('10014', '3620580'), ('10016', '3620580'), ('10017', '3620580'), ('10018', '3620580'), ('10019', '3620580'),
    ('10020', '3620580'), ('10021', '3620580'), ('10022', '3620580'), ('10023', '3620580'), ('10024', '3620580'), ('10025', '3620580'),
    ('10026', '3620580'), ('10027', '3620580'), ('10028', '3620580'), ('10029', '3620580'), ('10030', '3620580'), ('10031', '3620580'),
    ('10032', '3620580'), ('10033', '3620580'), ('10034', '3620580'), ('10035', '3620580'), ('10036', '3620580'), ('10037', '3620580'),
    ('10038', '3620580'), ('10039', '3620580'), ('10040', '3620580'), ('10044', '3620580'), ('10065', '3620580'), ('10069', '3620580'),
    ('10075', '3620580'), ('10103', '3620580'), ('10110', '3620580'), ('10111', '3620580'), ('10112', '3620580'), ('10115', '3620580'),
    ('10119', '3620580'), ('10128', '3620580'), ('10152', '3620580'), ('10153', '3620580'), ('10154', '3620580'), ('10162', '3620580'),
    ('10165', '3620580'), ('10167', '3620580'), ('10168', '3620580'), ('10169', '3620580'), ('10170', '3620580'), ('10171', '3620580'),
    ('10172', '3620580'), ('10173', '3620580'), ('10174', '3620580'), ('10177', '3620580'), ('10199', '3620580'), ('10271', '3620580'),
    ('10278', '3620580'), ('10279', '3620580'), ('10280', '3620580'), ('10282', '3620580'), ('10301', '3620580'), ('10302', '3620580'),
    ('10303', '3620580'), ('10304', '3620580'), ('10305', '3620580'), ('10306', '3620580'), ('10307', '3620580'), ('10308', '3620580'),
    ('10309', '3620580'), ('10310', '3620580'), ('10311', '3620580'), ('10312', '3620580'), ('10314', '3620580'), ('10451', '3620580'),
    ('10452', '3620580'), ('10453', '3620580'), ('10454', '3620580'), ('10455', '3620580'), ('10456', '3620580'), ('10457', '3620580'),
    ('10458', '3620580'), ('10459', '3620580'), ('10460', '3620580'), ('10461', '3620580'), ('10462', '3620580'), ('10463', '3620580'),
    ('10464', '3620580'), ('10465', '3620580'), ('10466', '3620580'), ('10467', '3620580'), ('10468', '3620580'), ('10469', '3620580'),
    ('10470', '3620580'), ('10471', '3620580'), ('10472', '3620580'), ('10473', '3620580'), ('10474', '3620580'), ('10475', '3620580'),
    ('10550', '3620580'), ('10803', '3620580'), ('11001', '3620580'), ('11004', '3620580'), ('11005', '3620580'), ('11040', '3620580'),
    ('11101', '3620580'), ('11102', '3620580'), ('11103', '3620580'), ('11104', '3620580'), ('11105', '3620580'), ('11106', '3620580'),
    ('11109', '3620580'), ('11201', '3620580'), ('11203', '3620580'), ('11204', '3620580'), ('11205', '3620580'), ('11206', '3620580'),
    ('11207', '3620580'), ('11208', '3620580'), ('11209', '3620580'), ('11210', '3620580'), ('11211', '3620580'), ('11212', '3620580'),
    ('11213', '3620580'), ('11214', '3620580'), ('11215', '3620580'), ('11216', '3620580'), ('11217', '3620580'), ('11218', '3620580'),
    ('11219', '3620580'), ('11220', '3620580'), ('11221', '3620580'), ('11222', '3620580'), ('11223', '3620580'), ('11224', '3620580'),
    ('11225', '3620580'), ('11226', '3620580'), ('11228', '3620580'), ('11229', '3620580'), ('11230', '3620580'), ('11231', '3620580'),
    ('11232', '3620580'), ('11233', '3620580'), ('11234', '3620580'), ('11235', '3620580'), ('11236', '3620580'), ('11237', '3620580'),
    ('11238', '3620580'), ('11239', '3620580'), ('11249', '3620580'), ('11354', '3620580'), ('11355', '3620580'), ('11356', '3620580'),
    ('11357', '3620580'), ('11358', '3620580'), ('11359', '3620580'), ('11360', '3620580'), ('11361', '3620580'), ('11362', '3620580'),
    ('11363', '3620580'), ('11364', '3620580'), ('11365', '3620580'), ('11366', '3620580'), ('11367', '3620580'), ('11368', '3620580'),
    ('11369', '3620580'), ('11370', '3620580'), ('11371', '3620580'), ('11372', '3620580'), ('11373', '3620580'), ('11374', '3620580'),
    ('11375', '3620580'), ('11377', '3620580'), ('11378', '3620580'), ('11379', '3620580'), ('11385', '3620580'), ('11411', '3620580'),
    ('11412', '3620580'), ('11413', '3620580'), ('11414', '3620580'), ('11415', '3620580'), ('11416', '3620580'), ('11417', '3620580'),
    ('11418', '3620580'), ('11419', '3620580'), ('11420', '3620580'), ('11421', '3620580'), ('11422', '3620580'), ('11423', '3620580'),
    ('11424', '3620580'), ('11426', '3620580'), ('11427', '3620580'), ('11428', '3620580'), ('11429', '3620580'), ('11430', '3620580'),
    ('11432', '3620580'), ('11433', '3620580'), ('11434', '3620580'), ('11435', '3620580'), ('11436', '3620580'), ('11439', '3620580'),
    ('11451', '3620580'), ('11691', '3620580'), ('11692', '3620580'), ('11693', '3620580'), ('11694', '3620580'), ('11697', '3620580'),
    ('19004', '4218990'), ('19102', '4218990'), ('19103', '4218990'), ('19104', '4218990'), ('19106', '4218990'), ('19107', '4218990'),
    ('19108', '4218990'), ('19109', '4218990'), ('19111', '4218990'), ('19112', '4218990'), ('19114', '4218990'), ('19115', '4218990'),
    ('19116', '4218990'), ('19118', '4218990'), ('19119', '4218990'), ('19120', '4218990'), ('19121', '4218990'), ('19122', '4218990'),
    ('19123', '4218990'), ('19124', '4218990'), ('19125', '4218990'), ('19126', '4218990'), ('19127', '4218990'), ('19128', '4218990'),
    ('19129', '4218990'), ('19130', '4218990'), ('19131', '4218990'), ('19132', '4218990'), ('19133', '4218990'), ('19134', '4218990'),
    ('19135', '4218990'), ('19136', '4218990'), ('19137', '4218990'), ('19138', '4218990'), ('19139', '4218990'), ('19140', '4218990'),
    ('19141', '4218990'), ('19142', '4218990'), ('19143', '4218990'), ('19144', '4218990'), ('19145', '4218990'), ('19146', '4218990'),
    ('19147', '4218990'), ('19148', '4218990'), ('19149', '4218990'), ('19150', '4218990'), ('19151', '4218990'), ('19152', '4218990'),
    ('19153', '4218990'), ('19154', '4218990'), ('19428', '4218990'), ('19444', '4218990'), ('33010', '1200390'), ('33012', '1200390'),
    ('33013', '1200390'), ('33014', '1200390'), ('33015', '1200390'), ('33016', '1200390'), ('33018', '1200390'), ('33030', '1200390'),
    ('33031', '1200390'), ('33032', '1200390'), ('33033', '1200390'), ('33034', '1200390'), ('33035', '1200390'), ('33039', '1200390'),
    ('33054', '1200390'), ('33055', '1200390'), ('33056', '1200390'), ('33101', '1200390'), ('33109', '1200390'), ('33122', '1200390'),
    ('33125', '1200390'), ('33126', '1200390'), ('33127', '1200390'), ('33128', '1200390'), ('33129', '1200390'), ('33130', '1200390'),
    ('33131', '1200390'), ('33132', '1200390'), ('33133', '1200390'), ('33134', '1200390'), ('33135', '1200390'), ('33136', '1200390'),
    ('33137', '1200390'), ('33138', '1200390'), ('33139', '1200390'), ('33140', '1200390'), ('33141', '1200390'), ('33142', '1200390'),
    ('33143', '1200390'), ('33144', '1200390'), ('33145', '1200390'), ('33146', '1200390'), ('33147', '1200390'), ('33149', '1200390'),
    ('33150', '1200390'), ('33154', '1200390'), ('33155', '1200390'), ('33156', '1200390'), ('33157', '1200390'), ('33158', '1200390'),
    ('33160', '1200390'), ('33161', '1200390'), ('33162', '1200390'), ('33165', '1200390'), ('33166', '1200390'), ('33167', '1200390'),
    ('33168', '1200390'), ('33169', '1200390'), ('33170', '1200390'), ('33172', '1200390'), ('33173', '1200390'), ('33174', '1200390'),
    ('33175', '1200390'), ('33176', '1200390'), ('33177', '1200390'), ('33178', '1200390'), ('33179', '1200390'), ('33180', '1200390'),
    ('33181', '1200390'), ('33182', '1200390'), ('33183', '1200390'), ('33184', '1200390'), ('33185', '1200390'), ('33186', '1200390'),
    ('33187', '1200390'), ('33189', '1200390'), ('33190', '1200390'), ('33193', '1200390'), ('33194', '1200390'), ('33196', '1200390'),
    ('34141', '1200390'), ('55101', '2733840'), ('55102', '2733840'), ('55103', '2733840'), ('55104', '2733840'), ('55105', '2733840'),
    ('55106', '2733840'), ('55107', '2733840'), ('55108', '2733840'), ('55109', '2733840'), ('55113', '2733840'), ('55114', '2733840'),
    ('55116', '2733840'), ('55117', '2733840'), ('55118', '2733840'), ('55119', '2733840'), ('55130', '2733840'), ('55155', '2733840'),
    ('55401', '2721240'), ('55402', '2721240'), ('55403', '2721240'), ('55404', '2721240'), ('55405', '2721240'), ('55406', '2721240'),
    ('55407', '2721240'), ('55408', '2721240'), ('55409', '2721240'), ('55410', '2721240'), ('55411', '2721240'), ('55412', '2721240'),
    ('55413', '2721240'), ('55414', '2721240'), ('55415', '2721240'), ('55416', '2721240'), ('55417', '2721240'), ('55418', '2721240'),
    ('55419', '2721240'), ('55421', '2721240'), ('55422', '2721240'), ('55423', '2721240'), ('55430', '2721240'), ('55450', '2721240'),
    ('55454', '2721240'), ('55455', '2721240'), ('60007', '1709930'), ('60018', '1709930'), ('60106', '1709930'), ('60176', '1709930'),
    ('60601', '1709930'), ('60602', '1709930'), ('60603', '1709930'), ('60604', '1709930'), ('60605', '1709930'), ('60606', '1709930'),
    ('60607', '1709930'), ('60608', '1709930'), ('60609', '1709930'), ('60610', '1709930'), ('60611', '1709930'), ('60612', '1709930'),
    ('60613', '1709930'), ('60614', '1709930'), ('60615', '1709930'), ('60616', '1709930'), ('60617', '1709930'), ('60618', '1709930'),
    ('60619', '1709930'), ('60620', '1709930'), ('60621', '1709930'), ('60622', '1709930'), ('60623', '1709930'), ('60624', '1709930'),
    ('60625', '1709930'), ('60626', '1709930'), ('60628', '1709930'), ('60629', '1709930'), ('60630', '1709930'), ('60631', '1709930'),
    ('60632', '1709930'), ('60633', '1709930'), ('60634', '1709930'), ('60636', '1709930'), ('60637', '1709930'), ('60638', '1709930'),
    ('60639', '1709930'), ('60640', '1709930'), ('60641', '1709930'), ('60642', '1709930'), ('60643', '1709930'), ('60644', '1709930'),
    ('60645', '1709930'), ('60646', '1709930'), ('60647', '1709930'), ('60649', '1709930'), ('60651', '1709930'), ('60652', '1709930'),
    ('60653', '1709930'), ('60654', '1709930'), ('60655', '1709930'), ('60656', '1709930'), ('60657', '1709930'), ('60659', '1709930'),
    ('60660', '1709930'), ('60661', '1709930'), ('60707', '1709930'), ('60804', '1709930'), ('60805', '1709930'), ('60827', '1709930'),
    ('75001', '4816230'), ('75006', '4816230'), ('75007', '4816230'), ('75039', '4816230'), ('75041', '4816230'), ('75051', '4816230'),
    ('75061', '4816230'), ('75062', '4816230'), ('75115', '4816230'), ('75125', '4816230'), ('75134', '4816230'), ('75141', '4816230'),
    ('75146', '4816230'), ('75149', '4816230'), ('75150', '4816230'), ('75159', '4816230'), ('75172', '4816230'), ('75180', '4816230'),
    ('75201', '4816230'), ('75202', '4816230'), ('75203', '4816230'), ('75204', '4816230'), ('75205', '4816230'), ('75206', '4816230'),
    ('75207', '4816230'), ('75208', '4816230'), ('75209', '4816230'), ('75210', '4816230'), ('75211', '4816230'), ('75212', '4816230'),
    ('75214', '4816230'), ('75215', '4816230'), ('75216', '4816230'), ('75217', '4816230'), ('75218', '4816230'), ('75219', '4816230'),
    ('75220', '4816230'), ('75223', '4816230'), ('75224', '4816230'), ('75225', '4816230'), ('75226', '4816230'), ('75227', '4816230'),
    ('75228', '4816230'), ('75229', '4816230'), ('75230', '4816230'), ('75231', '4816230'), ('75232', '4816230'), ('75233', '4816230'),
    ('75234', '4816230'), ('75235', '4816230'), ('75236', '4816230'), ('75237', '4816230'), ('75238', '4816230'), ('75240', '4816230'),
    ('75241', '4816230'), ('75243', '4816230'), ('75244', '4816230'), ('75246', '4816230'), ('75247', '4816230'), ('75248', '4816230'),
    ('75251', '4816230'), ('75252', '4816230'), ('75253', '4816230'), ('75254', '4816230'), ('75270', '4816230'), ('75287', '4816230'),
    ('75390', '4816230'), ('76008', '4819700'), ('76012', '4819700'), ('76013', '4819700'), ('76016', '4819700'), ('76036', '4819700'),
    ('76102', '4819700'), ('76103', '4819700'), ('76104', '4819700'), ('76105', '4819700'), ('76106', '4819700'), ('76107', '4819700'),
    ('76108', '4819700'), ('76109', '4819700'), ('76110', '4819700'), ('76111', '4819700'), ('76112', '4819700'), ('76114', '4819700'),
    ('76115', '4819700'), ('76116', '4819700'), ('76117', '4819700'), ('76119', '4819700'), ('76120', '4819700'), ('76123', '4819700'),
    ('76126', '4819700'), ('76127', '4819700'), ('76129', '4819700'), ('76132', '4819700'), ('76133', '4819700'), ('76134', '4819700'),
    ('76135', '4819700'), ('76137', '4819700'), ('76140', '4819700'), ('76164', '4819700'), ('77001', '4823640'), ('77002', '4823640'),
    ('77003', '4823640'), ('77004', '4823640'), ('77005', '4823640'), ('77006', '4823640'), ('77007', '4823640'), ('77008', '4823640'),
    ('77009', '4823640'), ('77010', '4823640'), ('77011', '4823640'), ('77012', '4823640'), ('77013', '4823640'), ('77015', '4823640'),
    ('77016', '4823640'), ('77017', '4823640'), ('77018', '4823640'), ('77019', '4823640'), ('77020', '4823640'), ('77021', '4823640'),
    ('77022', '4823640'), ('77023', '4823640'), ('77024', '4823640'), ('77025', '4823640'), ('77026', '4823640'), ('77027', '4823640'),
    ('77028', '4823640'), ('77029', '4823640'), ('77030', '4823640'), ('77031', '4823640'), ('77033', '4823640'), ('77035', '4823640'),
    ('77036', '4823640'), ('77037', '4823640'), ('77042', '4823640'), ('77044', '4823640'), ('77045', '4823640'), ('77046', '4823640'),
    ('77047', '4823640'), ('77048', '4823640'), ('77049', '4823640'), ('77050', '4823640'), ('77051', '4823640'), ('77053', '4823640'),
    ('77054', '4823640'), ('77055', '4823640'), ('77056', '4823640'), ('77057', '4823640'), ('77061', '4823640'), ('77063', '4823640'),
    ('77071', '4823640'), ('77074', '4823640'), ('77075', '4823640'), ('77076', '4823640'), ('77077', '4823640'), ('77078', '4823640'),
    ('77079', '4823640'), ('77081', '4823640'), ('77085', '4823640'), ('77087', '4823640'), ('77088', '4823640'), ('77089', '4823640'),
    ('77091', '4823640'), ('77092', '4823640'), ('77093', '4823640'), ('77096', '4823640'), ('77098', '4823640'), ('77204', '4823640'),
    ('77396', '4823640'), ('77401', '4823640'), ('77477', '4823640'), ('77489', '4823640'), ('78201', '4838730'), ('78202', '4838730'),
    ('78203', '4838730'), ('78204', '4838730'), ('78205', '4838730'), ('78207', '4838730'), ('78208', '4838730'), ('78209', '4838730'),
    ('78210', '4838730'), ('78211', '4838730'), ('78212', '4838730'), ('78213', '4838730'), ('78214', '4838730'), ('78215', '4838730'),
    ('78219', '4838730'), ('78220', '4838730'), ('78222', '4838730'), ('78223', '4838730'), ('78225', '4838730'), ('78226', '4838730'),
    ('78228', '4838730'), ('78229', '4838730'), ('78234', '4838730'), ('78235', '4838730'), ('78244', '4838730'), ('85003', '0406330'),
    ('85004', '0406330'), ('85006', '0406330'), ('85007', '0406330'), ('85008', '0406330'), ('85009', '0406330'), ('85012', '0406330'),
    ('85013', '0406330'), ('85014', '0406330'), ('85015', '0406330'), ('85016', '0406330'), ('85017', '0406330'), ('85018', '0406330'),
    ('85019', '0406330'), ('85020', '0406330'), ('85021', '0406330'), ('85026', '0406330'), ('85031', '0406330'), ('85033', '0406330'),
    ('85034', '0406330'), ('85035', '0406330'), ('85040', '0406330'), ('85041', '0406330'), ('85042', '0406330'), ('85043', '0406330'),
    ('85051', '0406330'), ('85251', '0406330'), ('85253', '0406330'), ('85257', '0406330'), ('85301', '0406330'), ('85339', '0406330'),
    ('90001', '0622710'), ('90002', '0622710'), ('90003', '0622710'), ('90004', '0622710'), ('90005', '0622710'), ('90006', '0622710'),
    ('90007', '0622710'), ('90008', '0622710'), ('90010', '0622710'), ('90011', '0622710'), ('90012', '0622710'), ('90013', '0622710'),
    ('90014', '0622710'), ('90015', '0622710'), ('90016', '0622710'), ('90017', '0622710'), ('90018', '0622710'), ('90019', '0622710'),
    ('90020', '0622710'), ('90021', '0622710'), ('90022', '0622710'), ('90023', '0622710'), ('90024', '0622710'), ('90025', '0622710'),
    ('90026', '0622710'), ('90027', '0622710'), ('90028', '0622710'), ('90029', '0622710'), ('90031', '0622710'), ('90032', '0622710'),
    ('90033', '0622710'), ('90034', '0622710'), ('90035', '0622710'), ('90036', '0622710'), ('90037', '0622710'), ('90038', '0622710'),
    ('90039', '0622710'), ('90040', '0622710'), ('90041', '0622710'), ('90042', '0622710'), ('90043', '0622710'), ('90044', '0622710'),
    ('90045', '0622710'), ('90046', '0622710'), ('90047', '0622710'), ('90048', '0622710'), ('90049', '0622710'), ('90052', '0622710'),
    ('90056', '0622710'), ('90057', '0622710'), ('90058', '0622710'), ('90059', '0622710'), ('90061', '0622710'), ('90062', '0622710'),
    ('90063', '0622710'), ('90064', '0622710'), ('90065', '0622710'), ('90066', '0622710'), ('90067', '0622710'), ('90068', '0622710'),
    ('90069', '0622710'), ('90071', '0622710'), ('90073', '0622710'), ('90077', '0622710'), ('90079', '0622710'), ('90089', '0622710'),
    ('90094', '0622710'), ('90095', '0622710'), ('90201', '0622710'), ('90210', '0622710'), ('90211', '0622710'), ('90212', '0622710'),
    ('90220', '0622710'), ('90221', '0622710'), ('90230', '0622710'), ('90232', '0622710'), ('90241', '0622710'), ('90245', '0622710'),
    ('90247', '0622710'), ('90248', '0622710'), ('90249', '0622710'), ('90250', '0622710'), ('90255', '0622710'), ('90262', '0622710'),
    ('90270', '0622710'), ('90272', '0622710'), ('90274', '0622710'), ('90275', '0622710'), ('90280', '0622710'), ('90290', '0622710'),
    ('90291', '0622710'), ('90292', '0622710'), ('90293', '0622710'), ('90302', '0622710'), ('90303', '0622710'), ('90402', '0622710'),
    ('90403', '0622710'), ('90405', '0622710'), ('90501', '0622710'), ('90502', '0622710'), ('90504', '0622710'), ('90505', '0622710'),
    ('90640', '0622710'), ('90704', '0622710'), ('90710', '0622710'), ('90717', '0622710'), ('90731', '0622710'), ('90732', '0622710'),
    ('90744', '0622710'), ('90745', '0622710'), ('90746', '0622710'), ('90805', '0622710'), ('90806', '0622710'), ('90807', '0622710'),
    ('90810', '0622710'), ('90813', '0622710'), ('91030', '0622710'), ('91040', '0622710'), ('91042', '0622710'), ('91105', '0622710'),
    ('91201', '0622710'), ('91206', '0622710'), ('91214', '0622710'), ('91302', '0622710'), ('91303', '0622710'), ('91304', '0622710'),
    ('91306', '0622710'), ('91307', '0622710'), ('91311', '0622710'), ('91316', '0622710'), ('91321', '0622710'), ('91324', '0622710'),
    ('91325', '0622710'), ('91326', '0622710'), ('91330', '0622710'), ('91331', '0622710'), ('91335', '0622710'), ('91340', '0622710'),
    ('91342', '0622710'), ('91343', '0622710'), ('91344', '0622710'), ('91345', '0622710'), ('91352', '0622710'), ('91356', '0622710'),
    ('91364', '0622710'), ('91367', '0622710'), ('91371', '0622710'), ('91381', '0622710'), ('91387', '0622710'), ('91401', '0622710'),
    ('91402', '0622710'), ('91403', '0622710'), ('91405', '0622710'), ('91406', '0622710'), ('91411', '0622710'), ('91423', '0622710'),
    ('91436', '0622710'), ('91504', '0622710'), ('91505', '0622710'), ('91506', '0622710'), ('91601', '0622710'), ('91602', '0622710'),
    ('91604', '0622710'), ('91605', '0622710'), ('91606', '0622710'), ('91607', '0622710'), ('91608', '0622710'), ('91754', '0622710'),
    ('91803', '0622710'), ('91902', '0634320'), ('91942', '0634320'), ('91945', '0634320'), ('91950', '0634320'), ('91977', '0634320'),
    ('92037', '0634320'), ('92064', '0634320'), ('92071', '0634320'), ('92092', '0634320'), ('92093', '0634320'), ('92101', '0634320'),
    ('92102', '0634320'), ('92103', '0634320'), ('92104', '0634320'), ('92105', '0634320'), ('92106', '0634320'), ('92107', '0634320'),
    ('92108', '0634320'), ('92109', '0634320'), ('92110', '0634320'), ('92111', '0634320'), ('92113', '0634320'), ('92114', '0634320'),
    ('92115', '0634320'), ('92116', '0634320'), ('92117', '0634320'), ('92118', '0634320'), ('92119', '0634320'), ('92120', '0634320'),
    ('92121', '0634320'), ('92122', '0634320'), ('92123', '0634320'), ('92124', '0634320'), ('92126', '0634320'), ('92128', '0634320'),
    ('92129', '0634320'), ('92130', '0634320'), ('92131', '0634320'), ('92132', '0634320'), ('92134', '0634320'), ('92136', '0634320'),
    ('92139', '0634320'), ('92140', '0634320'), ('92145', '0634320'), ('92147', '0634320'), ('92161', '0634320'), ('92182', '0634320')
-- END GENERATED legacy_static_zip_evidence
), "changed" AS (
  UPDATE "learners" l
     SET "district_id" = a."canonical_nces_id"
    FROM "district_id_aliases" a
   WHERE l."district_id" = a."alias"
     AND (
       a."kind" = 'catalogue_slug'
       OR (
         a."kind" = 'legacy_static'
         AND length(regexp_replace(COALESCE(l."zip_code", ''), '[^0-9]', '', 'g')) >= 5
         AND (
           EXISTS (
             SELECT 1 FROM "zip_evidence" e
              WHERE e."leaid" = a."canonical_nces_id"
                AND e."zip" = left(regexp_replace(l."zip_code", '[^0-9]', '', 'g'), 5)
           )
           OR EXISTS (
             SELECT 1 FROM "zip_nces_district" z
              WHERE z."nces_id" = a."canonical_nces_id"
                AND z."weight" > 0
                AND z."zip" = left(regexp_replace(l."zip_code", '[^0-9]', '', 'g'), 5)
           )
         )
       )
     )
  RETURNING l."id", a."alias", a."canonical_nces_id", a."kind"
)
INSERT INTO "district_id_backfill_log" ("table_name", "row_id", "previous_value", "canonical_value", "alias_kind", "outcome")
SELECT 'learners', "id", "alias", "canonical_nces_id", "kind", 'rewritten' FROM "changed";
--> statement-breakpoint
-- learners (b): every legacy_static id still standing after (a) is an
-- unverified prefix guess — withdrawn (id and the guessed name), never promoted.
WITH "guessed" AS (
  SELECT l."id", l."district_name", a."alias", a."canonical_nces_id", a."kind"
    FROM "learners" l
    JOIN "district_id_aliases" a ON a."alias" = l."district_id" AND a."kind" = 'legacy_static'
), "logged" AS (
  INSERT INTO "district_id_backfill_log" ("table_name", "row_id", "previous_value", "previous_name", "canonical_value", "alias_kind", "outcome")
  SELECT 'learners', "id", "alias", "district_name", "canonical_nces_id", "kind", 'unverified_prefix_guess' FROM "guessed"
  RETURNING "row_id"
)
UPDATE "learners" l
   SET "district_id" = NULL,
       "district_name" = NULL
  FROM "logged"
 WHERE l."id" = "logged"."row_id";
--> statement-breakpoint
WITH "changed" AS (
  UPDATE "curriculum_assignments" ca
     SET "scope_id" = a."canonical_nces_id",
         "updated_at" = now()
    FROM "district_id_aliases" a
   WHERE ca."scope_type" = 'DISTRICT'
     AND ca."scope_id" = a."alias"
     AND a."kind" <> 'nces'
     AND NOT (
       ca."status" IN ('active', 'scheduled')
       AND EXISTS (
         SELECT 1 FROM "curriculum_assignments" twin
          WHERE twin."scope_type" = 'DISTRICT'
            AND twin."scope_id" = a."canonical_nces_id"
            AND COALESCE(twin."tenant_id"::text, 'platform') = COALESCE(ca."tenant_id"::text, 'platform')
            AND twin."subject" = ca."subject"
            AND twin."curriculum_version_id" = ca."curriculum_version_id"
            AND twin."effective_from" = ca."effective_from"
            AND twin."status" IN ('active', 'scheduled')
       )
     )
  RETURNING ca."id", a."alias", a."canonical_nces_id", a."kind"
)
INSERT INTO "district_id_backfill_log" ("table_name", "row_id", "previous_value", "canonical_value", "alias_kind")
SELECT 'curriculum_assignments', "id", "alias", "canonical_nces_id", "kind" FROM "changed";
--> statement-breakpoint
WITH "changed" AS (
  UPDATE "school_calendars" c
     SET "scope_id" = a."canonical_nces_id",
         "updated_at" = now()
    FROM "district_id_aliases" a
   WHERE c."scope_type" = 'DISTRICT'
     AND c."scope_id" = a."alias"
     AND a."kind" <> 'nces'
  RETURNING c."id", a."alias", a."canonical_nces_id", a."kind"
)
INSERT INTO "district_id_backfill_log" ("table_name", "row_id", "previous_value", "canonical_value", "alias_kind")
SELECT 'school_calendars', "id", "alias", "canonical_nces_id", "kind" FROM "changed";
