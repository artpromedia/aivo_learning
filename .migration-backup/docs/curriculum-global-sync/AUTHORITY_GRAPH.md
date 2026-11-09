# Curriculum Authority Graph (CC-12)

**Status:** implemented at the CC-12 mission commit (base `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`).
**Owner:** curriculum-svc (`services/curriculum-svc`). Contract parity: `@aivo/aivo-intelligence-contracts`
(`CurriculumAuthorityRecord`, `CurriculumAuthorityCoverage`, `CurriculumAuthorityResolution`).
**Evidence:** `docs/aivo-model-program/evidence/cc-12/`.

## Why

Until CC-12 the only registry was `frameworks.py`: nineteen **country codes**, one framework each.
`US` was one CCSS row standing in for fifty-one state authorities; `GB` was "UK National
Curriculum" for four nations that each publish their own; `IN` was "CBSE/ICSE" for a country with
national boards *and* state boards; `AE` was "UAE MOE" for a federation where most private-school
learners follow a school-selected British / American / Indian / IB framework under an emirate
regulator; `CA_INT` was a non-ISO code hiding thirteen provincial curricula; Saudi Arabia and Qatar
did not exist. Consumers routinely read "present in the registry" as "curriculum seeded", and the
identity-svc warm-start cache would persist "UK National Curriculum" for a Scottish learner.

## What the graph asserts — and only this

`services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json` (compiled from
`scripts/build_authority_graph.py`; `--check` is a CI gate; `graphVersion` is a content hash):

| Entity | Fields | Notes |
|---|---|---|
| **authority** | `authorityId` (stable slug), `displayName`, `authorityType`, `jurisdictionPath` (ISO-3166 country + ISO-3166-2 subdivision), `parentAuthorityId`, `frameworkFamilyId`, `languages` (BCP-47, ≥ 1), `gradeSchemeId`, `subjects` + `subjectsEvidence`, `editions[]`, `syncSourceIds`, `sourceCardIds` (CC-11 card ids, by id only), `selectable`, `notes` | A row means **registered** and nothing more. `subjects` are the platform subject ids the framework is *evidenced* to cover; `[]` carries exactly `subjectsEvidence: "not_evidenced"` (the compiler, the reader, the Zod schema and the JSON Schema `if/then/else` all refuse the two inconsistent states). Declared at the mission commit: `us-ccss` (ela, math — vendored CCSS), `gb-eng-dfe`, `ng-nerdc`, `ae-moe` (ela, math — ingested catalogue only), `aivo-platform` (16 seed subjects); every other authority is `not_evidenced`. The snapshot compiler refuses a pack whose subject its framework owner does not declare (planted-defect test). |
| **edition** (version) | `versionId` (`<authorityId>:<edition>`), `effectiveFrom`, `effectiveTo`, `supersedesVersionId` (forward link), `languages`, `gradeSchemeId`, `subjects`, `sourceCardIds`, `evidence`, `recordDigest` | **Immutable.** `supersededBy` is derived at load; a new edition is a new row; the Postgres table has an append-only trigger. `edition: "unspecified"` + `evidence: "registered_only"` says plainly that no source card evidences the current edition yet. `subjects` is part of `recordDigest`. |
| **country / subdivision default** | `code`, `defaultAuthorityId` (nullable), `selectionRequiredReason`, region `aliases` | `null` default = **selection required**. `US`, `GB`, `CA`, `AU`, `DE`, `IN`, `AE` have no country default; every Indian state and every emirate has no subdivision default. |
| **framework family** | `familyId`, `legacyFrameworkCode`, `ownerAuthorityId` | Content packs attach through `frameworkCode` → family → owner. |
| **alias** | the OLD codes (`US`, `GB`, `CA_INT`, `CA`, `IN`, `DE`, `AE`, `AU`, …) with `lossy`, `lossReason`, `candidateAuthorityIds`, legacy name/code/scheme | A lossy alias never has a default and never resolves alone. `frameworks.py` is now this alias view (same strings as before, plus `lossy`). |

Authority types: `national, federal_context, constituent_nation, state, province, territory, land,
emirate, board, district, consortium, coordination, regulator, school_framework, homeschool,
platform`. Regulators (KHDA, ADEK, SPEA), coordination bodies (KMK, CMEC) and the US federal
context are `selectable: false` — selecting them is a category error the resolver names.

Modelled at the mission commit: US federal context + 50 states + DC + the CCSS consortium; England,
Scotland, Wales, Northern Ireland; Ireland; 13 Canadian provinces/territories + CMEC; ACARA + 8
states/territories; New Zealand; 16 Länder + KMK; NCERT, CBSE, CISCE + 11 state boards; UAE MoE +
3 emirate regulators + British/American/Indian-CBSE school-framework choices; IBO and Cambridge as
international school frameworks; explicit `sa-moe` and `qa-moehe` national/version records; NG, ZA,
KE, SG, PH, JP, KR, FR, BR, MX national systems; the AIVO platform baseline. 135 authorities, 147
subdivisions, 20 aliases (8 lossy), 13 grade schemes declared-but-unmapped (named, never silent).
`graphVersion` at the mission commit: `cag-f75e67554498d8f4`; 55 golden resolver cases.

## Coverage is derived, never declared

`curriculum_svc/coverage.py` computes, per authority × edition × subject × grade band × language:

```
registered → source_discovered → reference_ingested → crosswalked → content_grounded → training_eligible → certified
```

* `reference_ingested` / `content_grounded` come from the served catalogue (packs by
  `frameworkCode` → family owner; approved + district-bound or platform-baseline packs ground).
* `crosswalked`, `training_eligible`, `certified` come **only** from explicit providers
  (crosswalk domain CC-26, rights evidence CC-11, human certification). Defaults are zero.
* Attribution is conservative: a CCSS pack served to a Texas district is **CCSS coverage in US-TX**,
  listed on `us-tx-tea` as `frameworksServedInJurisdiction[isOwnFramework=false]` — never TEKS
  coverage. Edition attribution is `sole_edition`, `declared` (pack `authorityVersionId`) or
  `unattributed`; content language is `null` (unattributed) until a pack declares it.

Honest counts at the mission commit: 5 authorities `content_grounded` (`us-ccss`, `gb-eng-dfe`,
`ng-nerdc`, `ae-moe`, `aivo-platform`), 130 `registered`, 0 `training_eligible`, 0 `certified`.

## Resolution — exact pins or explicit unresolved

`GET /api/curriculum/jurisdictions/resolve` (and the `resolution` block on every `/lookup`):

Precedence for an in-school learner: **school pin > district (pin, or the district's served
framework) > parent / homeschool selection > jurisdiction default.** A `schoolingMode=homeschool`
learner never inherits school/district pins. Cross-country evidence is `conflicting_assignment`
(fails closed); a lower tier overridden in the same country is reported in `overridden`.

Never inferred: a ZIP may only name a catalogue district (an unmapped ZIP is
`postal_code_not_mapped` with **no** candidates); a catalogue district is attached to a
jurisdiction default only where it cannot change the answer (exactly one district inside the
resolved jurisdiction — under it, for a national default — serving nothing or the default's own
family); a bare sub-national country is `selection_required` with the candidates; a region with no
default (`AE`+`Dubai`, `IN`+`Maharashtra`) is `selection_required`; a regulator selection is
`authority_not_selectable`; two effective pins on one scope naming different authorities **or
different editions** are `conflicting_assignment`.

Pins: `authorityVersionId` (historical, exact), edition effective on `asOf` (two effective editions
is `edition_ambiguous`, never a coin toss), **language** — exact when the edition is published in
one language or the caller requested one of its languages; an edition published in several with no
request is `language_selection_required` (`selectionRequired: true`, `availableLanguages` listed;
list order is not evidence of a learner's language of instruction, so nothing is defaulted and
there is no `languageDefaulted` flag) — grade scheme + `gradePin` (unmapped scheme with a requested
grade is `grade_scheme_unmapped`; unknown label is `grade_band_unrecognized`).

HTTP: `200` resolved; `409` selection-required / conflict / unpinnable; `404` unknown country,
district, authority, edition; `400` malformed. Legacy fields (`districtId`, `region`,
`frameworkCode`, `frameworkName`, `gradeBandScheme`, `gradeBands`) remain **with their legacy
values** — `region` is the district's state/region code (`MN`, `England`, `Lagos`) or the
ISO-3166-2 suffix (`TX`), the value identity-svc persists as `state`; the subdivision's display name
is `resolvedJurisdiction.subdivisionName` — and `districtId` is now nullable.

### Content routes use the same resolver

`GET /lookup`, `GET /skills/{id}/path` and `POST /validate` derive their DISTRICT SCOPE through the
same resolver over the caller's actual evidence (`country`, `region`, `zipCode`/`postalCode`,
`districtId`, `schoolId`, `learnerId`, `language`). The country-level "first district in the
bucket" resolver is gone: `/lookup?country=GB`, `?country=AE`, `?country=AE&region=Dubai`,
`?country=IN&region=Maharashtra`, `?country=US`, `?zipCode=<unmapped>` answer with the resolver's
explicit unresolved body (same status and reason as `/jurisdictions/resolve`) and serve nothing.
An explicit `districtId`, a mapped ZIP or a guarded default district (`GB`+`England` →
`gb-england`, `NG` → `ng-lagos-state`) serves content with `resolution.status = "resolved"`. When
the district is evidenced but a finalisation pin is missing (`language_selection_required`,
`grade_scheme_unmapped`, `grade_band_unrecognized`, `district_multiple_frameworks`, …; an
allow-list in `routes/lookup.py`), content is served **by district scope** and `resolution` is the
explicit unresolved block naming the missing pin. A resolved authority with no seeded district
(`SA`) is `200` with exact pins and empty content on `/lookup`, `404` on `/path` and `/validate`.

Explicit pins are authored via `PUT/GET/DELETE /api/curriculum/admin/authority-pins`
(memory/postgres persistence; validated against the graph; `curriculum_authority_pins` table).

## Migration / import path

* `packages/db/drizzle/0251_curriculum_authority_graph.sql` (+ hand-written down): additive
  tables `curriculum_authorities`, `curriculum_authority_versions` (append-only trigger),
  `curriculum_jurisdiction_defaults`, `curriculum_authority_aliases`, `curriculum_authority_pins`,
  and `curriculum_content_packs.authority_version_id`. Existing `curriculum_frameworks` country
  rows are migrated **verbatim** into aliases with `lossy = NULL` (= unknown, treated as lossy).
* `services/curriculum-svc/scripts/import_authority_graph.py --sql` emits idempotent SQL from the
  committed JSON (editions `ON CONFLICT DO NOTHING`) that **verifies every stored edition's
  `record_digest` against the artifact inside the same transaction** and aborts — applying nothing,
  naming the drifted `version_id`s — when a committed edition changed under the same id (a changed
  edition must be a new, superseding row). `--check-sql` emits the read-only check alone for
  operators. `--report` writes the lossy-mapping report (`evidence/cc-12/lossy-mappings.json`):
  every lossy alias, every district/pack keyed by a legacy code and how it maps, plus every edition
  digest (`editionDigests`) to diff against a live database. `subjects` columns are populated from
  the artifact.
* Verified locally against a throwaway PostgreSQL 16 database via `psql`
  (`tests/test_authority_store.py`): up, idempotent re-apply, alias migration, import, immutability
  trigger, pin uniqueness/FKs, down, re-up, and the planted-defect re-import of a drifted edition
  (aborts, rolls back the whole batch, `--check-sql` fails read-only, unchanged artifact still
  idempotent). The Python `PostgresCatalogueStore` pin path itself is driver-level code that this
  environment (no `psycopg`) cannot execute — see the evidence bundle; its pin DELETE statement is
  exercised through `psql` with the parsed identity of a namespaced (`:`-containing) scope id.

## Consumers

* **identity-svc** `curriculum-lookup.ts`: an explicit unresolved answer from curriculum-svc
  (including `language_selection_required`) routes the learner to manual review (with
  `unresolvedReason` and `candidateAuthorityIds`) and is never overridden by the warm-start cache;
  a resolved answer carries `authorityId`, `authorityVersionId`, `coverageState`, and persists the
  legacy `region` CODE as `state` (test pins `MN`). The cache's single `country_match` row for a
  sub-national country is treated as the guess it is; the set `SUBNATIONAL_AUTHORITY_COUNTRIES` is
  a copy of the graph's lossy aliases and a test asserts it equals the committed artifact.
* **ai-svc** `curriculum_client._resolve_location` calls `/jurisdictions/resolve` with
  `country`+`region` only; for `AE`+`Dubai` that is now an explicit `409` and grounding degrades to
  empty (fail closed) until the caller passes the learner's `districtId`/`schoolId` (follow-up,
  outside this mission's areas).
* **platform-admin** `curriculum-mappings` preview renders "No jurisdiction resolved" for a `200`
  resolved authority with `districtId: null` (SA/QA) and hides the `409` reason — follow-up snippet
  recorded in the mission report (outside this mission's areas).
* **admin district list** (`/admin/districts`): legacy alias strings are flagged `frameworkLossy`;
  `servedFrameworkFamilies` and `jurisdictionDefaultAuthorityId` are derived.
* **`scripts/check-curriculum-state-claims.mjs`** gains a rule against hard-coded
  "seeded / certified curriculum" copy in the apps, with `--self-test`.

## Follow-ups (recorded, not claimed)

* Grade-band tables for the 13 declared-but-unmapped schemes (`SA-GRADES`, `QA-GRADES`,
  `GB-SCT-CFE`, `GB-WLS-STEPS`, `GB-NIR-KS`, `CA-QC-LEVELS`, `DE-KLASSEN`, `SG-PRIMARY`,
  `JP-GRADES`, `KR-GRADES`, `FR-NIVEAUX`, `BR-ANOS`, `MX-GRADOS`) live in `@aivo/scoring`.
* Edition evidence (`registered_only` → a CC-11 source card) for every authority except
  `us-ccss:2010` and the four UK nations' dated editions.
* Crosswalk (`crosswalked`) and rights (`training_eligible`) providers are wired as hooks with
  zero defaults until CC-26 / CC-11 supply them.
