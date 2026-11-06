# curriculum-svc

`curriculum-svc` is a small read-only FastAPI service that consolidates
curriculum lookup over the data shapes defined in `@aivo/skill-graphs`
and `@aivo/content-pack`. It is the canonical replacement for the
LLM-synthesized curriculum that lived in `brain-svc/curriculum.py` —
brain-svc and tutor-svc should call here for "what should this learner
study next" questions, and reserve LLM calls for personalization.

Initial scope (this PR):

- Read-only catalogue served from a JSON snapshot bundled under
  `src/curriculum_svc/data/skill_graphs.json`. The snapshot is **compiled
  deterministically** from the per-jurisdiction source catalogues under
  `packages/content-pack/data/<jurisdiction>/catalogue.json` (US-CCSS plus
  NG-NERDC, AE-MOE, GB-NC) by `scripts/build_snapshot.py`; the service does
  not synthesize content at runtime. Regenerate with
  `python scripts/build_snapshot.py`; CI runs `--check` to fail on drift.
- `GET /api/curriculum/health` — health check.
- `GET /api/curriculum/jurisdictions/resolve` — resolve a learner's
  curriculum authority to EXACT pins (authority, edition, language, grade
  scheme) or an explicit `unresolved` body (see Jurisdictions below).
  Params: `country`, `region` / `subdivision` (ISO-3166-2), `postalCode`,
  `districtId`, `schoolId`, `learnerId`, `authorityId` (parent / homeschool
  selection), `authorityVersionId` (historical pin), `schoolingMode`,
  `asOf`, `gradeBand`, `language`, `subject`.
- `GET /api/curriculum/jurisdictions/authorities[/{authorityId}]`,
  `…/jurisdictions/coverage`, `…/jurisdictions/aliases` — the authority
  graph, its catalogue-derived coverage, and the lossy legacy country
  aliases (CC-12).
- `GET /api/curriculum/lookup` — lookup endpoint. At least one *filter*
  (`subject` / `gradeBand` / `skillId`) is required, plus a jurisdiction:
  - jurisdiction: a US `zipCode`/`postalCode`/`districtId`, or a
    `country` (+ optional `region`) for non-US learners. The district
    scope is derived by the authority resolver (CC-12): an explicit
    `districtId`, a ZIP mapped to a catalogue district, or the resolver's
    guarded jurisdiction-default district. A bare lossy country code
    (`GB`, `AE`, `IN`, `US`, …), a region with no default authority
    (`AE`+`Dubai`, `IN`+`Maharashtra`) or an unmapped ZIP names no
    district: the response is the resolver's explicit unresolved body
    (`409` / `404` / `400`) and nothing is served.
  - `subject` — math / ela / science / ...
  - `gradeBand` — K / 1 / 2 / ... (or a framework's own band, e.g.
    `Primary-3` for NG).
  - `skillId` — return one specific skill node + immediate prereqs.
  - `language` — the learner's language of instruction; required for an
    exact pin when the edition is published in several languages.
  - every response carries `resolution`: exact pins, or an explicit
    unresolved reason (e.g. `language_selection_required` — content is
    still served BY DISTRICT SCOPE, and the block says which pin is
    missing).
- `GET /api/curriculum/skills/{skill_id}/path` — return the prerequisite
  chain leading up to a skill (longest-first), useful for the brain-svc
  "next-action" endpoint. Same jurisdiction/scope rule and `resolution`
  block as `/lookup`; `POST /api/curriculum/validate` likewise.

## Jurisdictions and the authority graph (CC-12)

The registry is the versioned **authority graph** in
`data/curriculum_authorities.json` (compiled by
`scripts/build_authority_graph.py`, `--check` in CI): stable `authorityId`
slugs (`us-tx-tea`, `gb-sct-es`, `ca-on-moe`, `de-by-stmuk`, `in-cbse`,
`ae-du-khda`, `sa-moe`, `qa-moehe`, …) with an ISO-3166 `jurisdictionPath`,
a parent, a framework family, languages, a grade scheme, evidenced
`subjects` (or an explicit `not_evidenced`) and immutable edition rows. The OLD country codes (`US`, `GB`, `CA_INT`, `IN`, `DE`,
`AE`, …) survive as **aliases**; the ones that collapsed several authorities
are marked `lossy` and never resolve on their own.

**Registry presence is not seeded curriculum.** A row means `registered`.
Coverage (`registered → source_discovered → reference_ingested →
crosswalked → content_grounded → training_eligible → certified`) is derived
from the served catalogue on every read (`coverage.py`); every response
carries `coverage.state` and a `registryNote`.

Resolution precedence for an in-school learner is `schoolId` pin >
`districtId` (pin, or the district's served framework; a US `postalCode`
may only name a catalogue district) > `authorityId` selection >
jurisdiction default. A `schoolingMode=homeschool` learner inherits nothing
from a school or district. A bare `US` / `GB` / `CA` / `AU` / `DE` / `IN` /
`AE` — or an unmapped ZIP — is answered with an explicit
`409 {status:"unresolved", reason, selectionRequired, candidates}`; an
unknown country / district / edition is `404`; malformed input is `400`.
Nothing is inferred from a ZIP code or a country, and a non-US learner is
**never** silently mapped to US/CCSS. The language pin is exact or
explicit: an edition published in one language pins it; one published in
several (`sa-moe` ar-SA/en-SA, `ie-ncca` en-IE/ga, …) with no `language`
requested is `409 language_selection_required` with `availableLanguages`
— list order is never evidence. The legacy `region` field keeps the
state/region CODE (`MN`) that identity-svc persists; the subdivision's
display name is `resolvedJurisdiction.subdivisionName`. Explicit pins are
authored through `/admin/authority-pins`; a learner pinned to an old
edition keeps it when a new one is published, and two effective pins on
one scope naming different editions are a `conflicting_assignment`. See
[docs/curriculum-global-sync/AUTHORITY_GRAPH.md](../../docs/curriculum-global-sync/AUTHORITY_GRAPH.md).

## District ids, ZIPs and state standards (BX10 phase 1)

- **One district id.** Every US catalogue district carries its NCES LEAID
  (`tx-houston-isd` ↔ `4823640`); `districtId` accepts either on `/lookup`,
  `/skills/{id}/path` and `/jurisdictions/resolve`. `import_ccss.py` keeps the
  LEAID from `sources/nces/top-districts.json` and names verified LEAIDs for
  the two hand-catalogue districts; `build_snapshot.py` refuses a US district
  without a valid LEAID.
- **ZIPs resolve through NCES**, from a byte-identical copy of
  `packages/db/data/nces/nces-directory.json.gz` (the artifact identity-svc's
  zip-district-resolver uses; `build_snapshot.py --check` gates drift): the
  ZIP's dominant LEA → the catalogue district carrying that LEAID. The
  catalogue's own `zipCodes` are metadata only.
- **Honest CCSS labelling.** Every response that resolves a US authority
  carries `standardsProvenance`: `ccss` for a state whose standards ARE the
  CCSS (evidenced), `ccss_proxy_for_<st>` where the CCSS stands in for state
  standards AIVO has not ingested (never adopted: TX, VA, AK, NE, MN math;
  replaced: IN, OK, SC, FL; or unverified), with an `adultNotice` sentence.
  The per-state relationship + evidence table is
  `src/curriculum_svc/state_standards.py`. CCSS content packs are split into
  `us-ccss-import-*` (CCSS states) and `us-ccss-proxy-*` (everyone else) —
  same skills; a gate-admitted state pack supersedes the proxy per subject
  and band.
- **State standards terms gate (D-30).** A `stateStandards` source catalogue
  compiles only when its CC-23 source card is `decided` with a serving
  classification and a licence permitting commercial redistribution, and its
  text is verbatim from a digest-pinned document. Texas
  (`us-tx-tea-standards-portal`, awaiting review) is refused. The synthetic
  US-ZZ fixture (`packages/content-pack/data/us-zz/`) folds only in tests
  (`compile_snapshot(include_synthetic=True, source_card_registry=…)`); the
  bundled snapshot can never carry it (compiler skip + load-time refusal).

## Authentication

Every route except `GET /api/curriculum/health` requires one of two real
credential modes:

1. **Service token** — `X-Service-Token: <token>` matching
   `INTERNAL_SERVICE_TOKEN`, for service-to-service calls (brain-svc,
   tutor-svc, …). The comparison is constant-time.
2. **User JWT** — `Authorization: Bearer <jwt>`, a real RS256 access
   token issued by identity-svc and verified against the shared
   `JWT_PUBLIC_KEY` (the SPKI PEM public half of the platform keypair).
   Verification enforces the signature, `exp`, and `iss`
   (`aivo:identity-svc`), pins `alg=RS256` (rejecting `alg: none` and
   HS256-confusion), and optionally checks `aud` when `JWT_AUDIENCE` is
   set. On success the route receives a `Principal`
   (`mode` / `sub` / `role` / `tenantId`).

In non-production environments the dev token `aivo-internal-dev-token`
is accepted so local compose and unit tests work without a generated
secret.

**Production fail-closed:** the service refuses to boot if neither
`INTERNAL_SERVICE_TOKEN` nor `JWT_PUBLIC_KEY` is configured
(`NODE_ENV=production`/`ENV=production`). It never silently accepts an
unverified token.

## Grounding references (internal, B21)

`POST /internal/grounding/references` supplies the `curriculumReferences`
the model-serving gateway's strict grounding guardrail requires
(`docs/aivo-model-program/SERVING_GUARDRAILS.md` §4). It is
**service-token only** (`X-Service-Token`; a user JWT is 401), lives
outside the `/api/curriculum` prefix and is absent from the OpenAPI
document, so no public proxy reaches it.

```
POST /internal/grounding/references
{ "subject": "math", "gradeBand": "3-5", "language": "en", "jurisdiction": "US",
  "curriculum": "us-ccss",            // optional; resolved when exactly one is registered
  "standardCodes": ["3.NBT.A.2"],     // optional; official, prefix-less or alternate notation
  "skillId": "ccss.math.3.nbt.a.2",   // optional; resolved via the catalogue skill's source
  "query": "how do I add 345 and 278",  // <= 2000 chars
  "maxReferences": 6,                 // 1..12, default 12
  "maxBytes": 16384 }                 // 1..16384, default 16384
-> 200 { "references": [{ "passage": "...", "passageDigest": "sha256:<64 hex>",
                          "standardCode": "CCSS.Math.Content.3.NBT.A.2", "authority": "CCSS" }],
         "scope": { "subject": "math", "gradeBand": "3-5", "language": "en",
                    "jurisdiction": "US", "curriculum": "us-ccss" },
         "coverage": "evaluated-limited", "assetDigest": "sha256:..." }
```

- Passages are verbatim source statements; `passageDigest` is the
  gateway's `grounding.passage_digest`; `standardCode` is the official
  notation (the shape the gateway's `STANDARDS_CODE_RE` accepts).
- Selection: requested standards first, then the scope's passages ranked
  by IDF-weighted token overlap with `query` (deterministic, no model, no
  network), stopping at `maxReferences` / `maxBytes`.
- `coverage` is the gateway's own supported-coverage matrix verdict for the
  scope; an `unsupported` scope (or one with no registered source, e.g.
  `9-12`, `science`) answers `references: []`.
- Sources come from the registry
  `packages/content-pack/data/sources/grounding-registry.json`: one entry
  per source with its scope, format, license provenance
  (`servingClearance` must be `cleared`) and the sha256 of every file.
  Coverage expands by adding an entry and its committed files.
- `503 dependency-unavailable` when the registry, a pinned file or the
  matrix cannot load; in production the service refuses to boot instead.

Environment (GROUNDING_REFERENCES):

| Variable | Default |
| --- | --- |
| `GROUNDING_REFERENCES_REGISTRY` | nearest ancestor's `packages/content-pack/data/sources/grounding-registry.json` (`/app/...` in the image) |
| `GROUNDING_COVERAGE_MATRIX` | nearest ancestor's `ml/evals/coverage/supported-matrix.json` (the file the gateway reads) |
| `GROUNDING_COVERAGE_POOL` | `aivo-tutor` |
| `GROUNDING_EVAL_LANE_ENABLED` | unset — `1` opens the B24 eval lane (below) |
| `AIVO_EVAL_ENVIRONMENT` | unset — `1` additionally required for the eval lane in production |

### Eval-only reference lane (B24)

A qualification run for a NEW coverage cell needs references while the
matrix still says `unsupported` (B21 gap 3). The request field
`"evalLane": true` serves a scope whose registered sources exist even when
the matrix says `unsupported`; `coverage` is still reported honestly from
the matrix. The lane is refused (`403 forbidden`) unless the deployment
sets `GROUNDING_EVAL_LANE_ENABLED=1`, and in production additionally
`AIVO_EVAL_ENVIRONMENT=1`. Serving callers (B08's ai-svc client) never
send `evalLane`; a test pins its absence from ai-svc.

### AIVO-owned sources (decision D-25, decided 2026-11-05)

`packages/content-pack/scripts/build-aivo-grounding-sources.mjs` compiles
AIVO-authored skill summaries and lesson copy into
`data/sources/aivo-owned/*.jsonl` plus the separate registry
`data/sources/grounding-registry.aivo-owned.json`. Under decision D-25
(decided 2026-11-05 by the owner;
`docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25`) every entry
is `servingClearance: "cleared"`: AIVO-owned text is the grounding
reference source for all 14 subjects. The provider still refuses any
source whose clearance is not `cleared`, and serving to learners stays
gated by the coverage matrix (`unsupported` until qualified) and the
eval-lane flags above.

## Authoring / CMS write path (Sprint 4)

The bundled snapshot is read-only. To maintain the catalogue at scale,
set `CURRICULUM_PERSISTENCE` to a mutable backend and use the admin API:

- `memory` — in-process mutable store seeded from the snapshot (dev/test).
- `postgres` — durable store backed by the `curriculum_*` tables
  (Drizzle schema in `packages/db/src/schema/curriculum.ts`, migration
  `0067_curriculum_catalogue.sql`); requires `CURRICULUM_DATABASE_URL`.

Admin-gated endpoints (service token or a user JWT carrying an admin role;
non-admins get 403). Writes are validated against the authoring contract
(`packages/curriculum-authoring/schema/curriculum-catalogue.schema.json`):

- `POST|PUT|DELETE /api/curriculum/admin/districts[/{id}]`
- `POST|PUT|DELETE /api/curriculum/admin/skills[/{id}]`
- `POST|PUT|DELETE /api/curriculum/admin/packs[/{id}]`
- `POST /api/curriculum/admin/reload` — rebuild the read model.

Malformed records return 422; packs referencing unknown districts/skills
return 422 with field errors. In the default `snapshot` mode these routes
return 503 (catalogue is read-only).

Future scope (out of this PR — tracked in INTEGRATION_STATUS.md):

- gRPC mode for low-latency in-cluster reads.
- Authoring CMS UI (admin-svc surface).

## Run

```
pip install -r requirements.txt
uvicorn curriculum_svc.main:app --port 3010
```

## Test

```
PYTHONPATH=src pytest tests/ -v
```
