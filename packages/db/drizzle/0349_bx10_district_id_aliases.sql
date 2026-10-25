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
-- 2. `district_id_backfill_log` — one row per rewritten value, so the down
--    migration can restore exactly what this backfill changed.
-- 3. BACKFILL (decision: REWRITE, not read-time aliasing): every
--    learners.district_id that is a non-canonical alias becomes its canonical
--    LEAID, and every DISTRICT-scope curriculum_assignments.scope_id likewise,
--    in the same migration, so published district curricula keep matching the
--    learners they were published for. An assignment whose canonical twin is
--    already live for the same (tenant, scope, subject, version, start) is
--    left untouched (curriculum_assignments_live_exact_uq would refuse it);
--    the twin already serves those learners.
--    Count affected rows BEFORE applying on real data:
--      SELECT a.kind, count(*) FROM learners l
--        JOIN district_id_aliases a ON a.alias = l.district_id AND a.kind <> 'nces'
--       GROUP BY a.kind;
--    (and the same join on curriculum_assignments.scope_id WHERE scope_type =
--    'DISTRICT'); after applying: SELECT table_name, alias_kind, count(*) FROM
--    district_id_backfill_log GROUP BY 1, 2.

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
  "canonical_value" varchar(16) NOT NULL,
  "alias_kind" varchar(24) NOT NULL,
  "backfilled_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
WITH "changed" AS (
  UPDATE "learners" l
     SET "district_id" = a."canonical_nces_id"
    FROM "district_id_aliases" a
   WHERE l."district_id" = a."alias"
     AND a."kind" <> 'nces'
  RETURNING l."id", a."alias", a."canonical_nces_id", a."kind"
)
INSERT INTO "district_id_backfill_log" ("table_name", "row_id", "previous_value", "canonical_value", "alias_kind")
SELECT 'learners', "id", "alias", "canonical_nces_id", "kind" FROM "changed";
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
