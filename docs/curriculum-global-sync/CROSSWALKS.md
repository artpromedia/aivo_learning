# Reviewed Curriculum Crosswalks (CC-26)

**Status:** implemented at the CC-26 mission commit (base `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`).
**Owner:** curriculum-svc (`services/curriculum-svc/src/curriculum_svc/crosswalks.py`,
`crosswalk_candidates.py`, `crosswalk_golden.py`, `routes/crosswalks.py`, `store.py`).
**Contract parity:** `@aivo/aivo-intelligence-contracts` → `CurriculumCrosswalkRecord`
(`src/curriculum-crosswalk.ts`, Zod in `src/curriculum-crosswalk-schema.ts`, generated
`schemas/CurriculumCrosswalkRecord.schema.json`). **Persistence:** migration
`0254_curriculum_crosswalks` (`packages/db/src/schema/curriculum-crosswalks.ts`).
**Evidence:** `docs/aivo-model-program/evidence/cc-26/`. **Depends on:** CC-12 (authority
graph, editions, `supersedes` links, pins) and CC-11 (source cards, referenced by id).

## Why

AIVO grounds the same concept across curriculum systems (a Texas learner using a CCSS pack, a
Dubai school delivering the British curriculum, a homeschool family following a Nigerian
scheme). The tempting shortcut — an embedding or token-overlap score presented as "this
standard equals that standard" — is exactly what this domain forbids. A similarity score is a
*candidate*; an *equivalence* is a dated, attributable decision by a curriculum expert who
looked at both standards in their own language and stated what differs.

## The record

`CrosswalkRecord` (Python) ≡ `CurriculumCrosswalkRecord` (TypeScript) ≡ the JSON Schema
artifact. Golden cases produced by the Python domain are validated by both suites.

| Field group | Fields | Rule |
|---|---|---|
| Identity | `crosswalkId` (= `cw-` + first 32 hex of `recordDigest`), `recordDigest` (sha256 of the stored fields), `lineageId` (the source/target pair), `recordVersion`, `supersedesCrosswalkId`, `supersededByCrosswalkId` (derived) | Immutable and content-addressed. A review, an abstention or a stale mark is a NEW record naming its predecessor; a record has at most one successor; a successor continues its predecessor's OWN chain (same `lineageId`, `recordVersion + 1`) — enforced by the ledger, by the store on every backend and by the Postgres row trigger `curriculum_crosswalks_chain_link`; the store, the ledger and the Postgres statement trigger all refuse in-place change and delete. |
| Source / target | `authorityId`, `authorityVersionId` (a CC-12 edition — FK in Postgres), `standardId`, `standardCode`, `label`, `summary`, `subject`, `gradeBand` (native label, verbatim), `normalizedGradeBands` (age-anchored projection), `language` (exact, or `null` when the edition is multilingual and unpinned — never guessed), `strand`, `gradeSchemeId` | Each authority keeps its own words. |
| Relation | `equivalent`, `broader`, `narrower`, `overlaps`, `prerequisite`, `progression`, `no_match`, `needs_review` | Candidates are always `needs_review`. Learner-facing planning relations: `equivalent`, `broader`, `narrower`. |
| Status | `candidate`, `reviewed_approved`, `reviewed_rejected`, `stale_needs_review` | |
| Confidence band | candidate-only: `candidate_strong` / `candidate_moderate` / `candidate_weak`; reviewed-only: `reviewed_confirmed` / `reviewed_qualified` / `reviewed_disputed` / `reviewed_rejected` | The prefix makes a candidate unmistakable; `validate_record`, the Zod `superRefine`, the JSON-Schema `allOf` and the Postgres CHECKs all refuse a candidate with a reviewed band (and the reverse). |
| Candidate score | `algorithmVersion`, `score`, `components` (published weights), `explanation[]`, `embeddingModelVersion` | Explainable; ends with "asserts no relation". |
| Evidence | `evidenceLocators[]` (`catalogue_skill`, `source_document`, `source_card`, `reviewer_note`, `algorithm_trace`), `graphVersion`, `curriculumVersion` | Exact version evidence on every record. |
| Provenance | `algorithmVersion`, `modelVersion`, `generatedBy`, `generatedAtUtc` | |
| Review | `reviewEvents[]` (`reviewer`, `reviewerRole`, `reviewedAtUtc`, `verdict` ∈ approve/reject/abstain, `relationAsserted`, `rationale`), derived `review`, `reviewerDisagreement`, `abstentions` | Every event is kept; disagreement is never erased. Once the decisive verdicts on a lineage disagree (whoever asserted them), the band is `reviewed_disputed` until the prevailing verdict has been asserted by `DISPUTE_RESOLUTION_QUORUM` = 2 DISTINCT experts; a reviewer repeating their own verdict is refused (`422`), and a stored row claiming a resolution its events do not show is refused by `validate_record`, the Zod `superRefine` and (as far as it can count) the JSON-Schema `allOf`. |
| Differences | `gradePhase` (`sameBand`, `bandDistance`, both native labels, note), `language` (`mismatch`, `uncertain`, `translationVerified`), `sequence`, `depth`, `terminology`, `jurisdictionSpecific` | `null` = NOT ASSESSED; `"none"` is an assertion. A learner-facing approval requires all four stated and, for an uncertain language pair, `translationVerified`. |
| Rights | `sourceCardDecisionRefs[]` (`sourceCardId`, `sourceCardVersion`, `decisionEventId` — by id only), `independence: "crosswalk_permission_is_not_a_training_right"` | No training flag exists anywhere on the record; strict schemas, `record_from_dict`, the store and a Postgres CHECK refuse one. |
| Staleness | `staleReason` (`source_edition_superseded`, `target_edition_superseded`, `*_expired`, `manual`; `authorityVersionId`, `supersededByVersionId`, `detail`) | |
| Derived | `learnerFacingEligible` = `reviewed_approved` ∧ relation ∈ {equivalent, broader, narrower} ∧ band ≠ `reviewed_disputed` | The only thing a planner may read. |

## Candidate generation — deterministic, explainable, never an approval

`crosswalk_candidates.generate_candidates(catalogue, graph, sourceEdition, targetEdition)`:

* standards of an edition = catalogue skills of packs whose framework family the edition's
  authority owns and which declare that edition (or the authority's sole edition);
* score = 0.35·Jaccard(label stems) + 0.20·Jaccard(label+summary stems) + 0.10·shared
  code-hierarchy segments + 0.15·strand overlap + 0.20·grade proximity (1.0 same age-anchored
  band, 0.5 adjacent, else 0). Subject mismatch is never proposed; grade proximity alone never
  proposes. Bands: ≥ 0.55 strong, ≥ 0.30 moderate, ≥ 0.12 weak;
* a language mismatch (primary subtags differ) or an unknown language caps the band at
  `candidate_weak` and marks the pair `uncertain`;
* up to `maxPerStandard` targets per source; each pair is one record (many-to-many is
  natural, nothing is collapsed);
* `propose_candidate` records a human-proposed pair (`manual-proposal/1.0.0`, `candidate_weak`)
  — still a candidate; the proposer may not review it.

**Embedding hook — HOLD.** `EmbeddingProvider` is a real interface and a semantic component
is real code, but `APPROVED_EMBEDDING_MODELS` is empty: offering any provider raises
`EmbeddingModelNotApprovedError`, `embeddingModelVersion` is `null` on every record, and
`GET /crosswalks/embedding-hook` says so. Approving a model is a curriculum-expert + rights
decision recorded by adding its version to the tuple (with a source card for the model).

## Review — human, role-gated, separated from generation

`POST /crosswalks/{id}/review` requires a **user JWT** with role `curriculum_expert`
(`CROSSWALK_REVIEWER_ROLES`); service tokens and every admin role are `403` (they may generate
candidates, never approve them). The domain refuses a reviewer whose identity equals
`generatedBy`, a stale record, a superseded record (`409`), a record whose source or target
edition is no longer current in the graph on the review date (superseded, expired or missing —
`422` naming the change and the remedy: apply the version impact and regenerate; an un-applied
impact is never a loophole for approving against a dead edition), an approval without a
mapping relation, a learner-facing approval with any difference unassessed, and an uncertain
language pair without `translationVerified`.

* `approve` → `reviewed_approved` with the asserted relation; band `reviewed_confirmed`,
  `reviewed_qualified` (a real difference was stated) or `reviewed_disputed` (the decisive
  verdicts on the lineage disagree — whoever asserted them, a reviewer changing their own mind
  included — and the verdict being recorded has not yet been asserted by two DISTINCT experts;
  not learner-facing until it has). The latest prior verdict is not special: one expert can
  never out-vote a colleague by submitting the same review twice — a reviewer who already
  asserted the verdict/relation on a disputed lineage is refused (`422`, nothing written) and
  only a *different* `curriculum_expert` can supply the concurrence. A `reject` always removes
  the mapping from learner-facing planning (fail closed); re-approving over it needs two
  distinct experts too. The disagreement stays in `reviewEvents` and `reviewerDisagreement`;
* `reject` → `reviewed_rejected`, relation `no_match` (terminal; not re-staled);
* `abstain` → the record stays exactly as it is (a candidate stays a candidate, an approved
  record keeps its verdict, band and differences); the abstention is stored. An abstention
  records NO assessment: a relation, a difference statement or `translationVerified` offered
  with it is refused (`422`) — a non-decisive reviewer can never rewrite the recorded
  differences of a learner-facing mapping.

## Stale / version impact

`GET /crosswalks/impact?authorityVersionId=` (read) and `POST /crosswalks/impact/apply`
(admin/service): for every current candidate / approved record whose source or target edition is
superseded (CC-12 `supersededBy`), expired (`effectiveTo`) or missing from the graph, a
`stale_needs_review` successor is written; the response lists the invalidated downstream pins —
CC-12 authority pins and content packs attributed to the affected editions, plus the crosswalk
ids. `manualReason` marks every current mapping touching an edition regardless of the graph.
The learner-facing read (`ledger.learner_facing`) refuses such records **before** the stale row
exists: nothing is carried forward silently. Stale records are not reviewed in place —
candidates are regenerated under the current editions (new lineage, new evidence).

**Honest scope of "invalidate downstream pins".** The crosswalk records ARE invalidated here
(stale successors, immediate exclusion from the learner-facing read). CC-12 authority pins
(`curriculum_authority_pins`) and content packs (`curriculum_content_packs`) are **enumerated for
their owners, never mutated**: the response carries `pinsMutated: false` and
`downstreamPinOwner`, and this module never writes to those tables (re-pinning is the pin
owner's explicit act — a CC-12 write-back / `needsRepin` signal is a recorded follow-up, see
below).

## API (`/api/curriculum`, auth: `X-Service-Token` or Bearer)

| Method + path | Auth | Purpose |
|---|---|---|
| `GET /crosswalks?status=&authorityVersionId=&standardId=&lineageId=&includeSuperseded=` | any | records with the closed vocabularies and the candidate note |
| `GET /crosswalks/review-queue` | any | current candidates |
| `GET /crosswalks/learner-facing?authorityVersionId=&standardId=&asOf=` | any | **the planner read** — reviewed, undisputed, learner-facing, editions current |
| `GET /crosswalks/impact?authorityVersionId=&asOf=` | any | version-impact analysis (read-only) |
| `GET /crosswalks/embedding-hook` | any | hook state (disabled: no approved model) |
| `GET /crosswalks/{id}` | any | record + chain |
| `POST /crosswalks/candidates` | service / admin | generate + persist candidates (`kind: crosswalk_candidates`) |
| `POST /crosswalks/proposals` | service / admin | a human-proposed candidate |
| `POST /crosswalks/{id}/review` | `curriculum_expert` user | approve / reject / abstain → new record |
| `POST /crosswalks/impact/apply` | service / admin | write stale successors |

Snapshot persistence (`CURRICULUM_PERSISTENCE=snapshot`): reads are an honest empty ledger,
writes are `503`. `memory` / `postgres`: the store's `crosswalks` entity kind is append-only
(identical content is a no-op, different content under an id is refused, delete is refused).

**Batch writes.** A request persists every record it produced through ONE
`store.append_crosswalks(rows)` call: the in-memory store takes its lock once and invalidates the
read model once; the Postgres store runs every INSERT in one transaction and reloads the
catalogue once (a candidate run between real editions writes hundreds of rows — per-row
transactions and full-catalogue reloads would be hundreds of reloads per request). Every row is
parsed and `validate_record`-checked before the first write, on every backend; a batch is
all-or-nothing.

**Concurrency.** Each request rebuilds the ledger from the store; two workers reviewing the same
candidate (or two candidate runs) both pass the in-memory checks and the SECOND write is refused
by the store — the in-memory store keeps one successor per predecessor and refuses an unknown
predecessor, the Postgres store hits `curriculum_crosswalks_supersedes_uq` (or the PK / an FK /
a CHECK / the `curriculum_crosswalks_chain_link` row trigger, which raises SQLSTATE class 23 with
its constraint name) and translates the driver's `IntegrityError` into `CrosswalkConflictError` —
which the routes answer as the documented `409`, never a 500. The first write wins; the loser
re-reads the current record.

**Chain link.** Both backends refuse, before writing, a successor that does not continue its
predecessor's own chain — a different `lineageId` (source/target pair) or a `recordVersion` that
is not the predecessor's + 1. Such a row (writable only through the store API by an import
script or admin tool, never by the routes) would otherwise make `ledger_from_records` raise and
every crosswalk endpoint answer 503 until it was investigated.

**Ledger integrity.** If a stored row ever fails to rebuild (a row altered outside the store, a
broken chain), every crosswalk endpoint answers an explicit `503` (`dependency-unavailable`,
"crosswalk ledger integrity failure …") until the row is investigated — never a bare 500, never a
partial ledger. The Postgres store refuses to start against a database without
`curriculum_crosswalks`, naming migration 0254 (a missing table is never read as "no
crosswalks").

## Coverage hook

`crosswalks.crosswalked_count_provider(ledger, graph)` supplies CC-12's `CoverageProviders.
crosswalked`: the number of distinct standards of a cell with a **learner-facing** reviewed
mapping — candidates count for nothing. Wiring it into `routes/jurisdictions.py::_coverage_fn`
is a CC-12-owned change recorded in the mission report, not made here.

## Migration 0254

`curriculum_crosswalks`: PK `crosswalk_id`; FKs to `curriculum_authorities` and
`curriculum_authority_versions` for both sides; CHECKs for every invariant above (candidate
shape, reviewed shape, rejected shape, stale shape, learner-facing shape, reviewer ≠ generator,
reviewer role, no training flag in `record`, id = content address, chain shape); partial unique
index on `supersedes_crosswalk_id`; append-only statement trigger; `curriculum_crosswalks_chain_link`
BEFORE INSERT row trigger (predecessor's lineage and version + 1 — a CHECK cannot read another
row). Down migration hand-written (drops the table, indexes, both triggers and functions;
nothing else is touched). Proven up → constraints → triggers → down → up on a throwaway
PostgreSQL 16 database (`tests/test_crosswalks_store.py`),
and the store's driver path (`psycopg`) on a second throwaway database in the same module.
`PostgresCatalogueStore.reload()` selects from `curriculum_crosswalks` unconditionally, so the
0254 journal entry must land in the same (or an earlier) commit as this code.

## Tests

`tests/test_crosswalks.py` (false friends, same label/different depth, one-to-many, translation
uncertainty, version change + pins, role gating, generator ≠ reviewer, no rights widening,
immutability/tamper, disagreement/abstention, dispute-resolution quorum — the disputing reviewer
can never resolve the dispute alone, a self-concurred band is refused by `validate_record` —,
embedding hook, coverage provider, validation matrix), `test_crosswalks_routes.py` (HTTP surface
incl. snapshot mode, store immutability, the chain-link rule on the store API and the quorum
rule over HTTP),
`test_crosswalks_golden.py` (committed golden == fresh build; every record validates against the
JSON Schema artifact; tampered records fail; vocabulary parity), `test_crosswalks_store.py`
(psql-driven migration cycle + the `psycopg` driver path on a throwaway database — a missing
`psql`/server/`psycopg` FAILS rather than skips wherever `CURRICULUM_DATABASE_URL`,
`AIVO_TEST_PG_ADMIN_URL` or `AIVO_REQUIRE_POSTGRES_TESTS=1` says Postgres is available — never on
a bare `CI` flag, which the infra-free matrix also sets), `test_crosswalks_pg.py` (the driver path against the migrated database
`CURRICULUM_DATABASE_URL` names — gated exactly like `test_authoring.py::test_postgres_store_
roundtrip`, self-importing the CC-12 graph rows when absent, re-run safe on the append-only
table). TypeScript: `src/curriculum-crosswalk.test.ts` over the same golden file.

## Follow-ups (recorded, not claimed)

* Wire `crosswalked_count_provider` into `routes/jurisdictions.py` (CC-12 file).
* CC-12 pin write-back: `GET /crosswalks/impact` / `POST /crosswalks/impact/apply` enumerate the
  affected authority pins and content packs (`pinsMutated: false`); a `needsRepin` /
  `invalidatedAt` signal on those pins is CC-12's interface to add — until then, re-pinning is
  the pin owner's explicit act on the list this endpoint returns.
* platform-admin has no BFF route to curriculum-svc's crosswalk endpoints (only the admin-svc
  jurisdiction proxy), so no console renders the review queue yet; add one through the platform
  BFF before touching `/platform/intel/review`.
* identity-svc must issue the `curriculum_expert` role; no seat exists today, so no review can
  be recorded through the API until it does (candidates can).
* Approve an embedding model (rights + expert review) before enabling the semantic component.
