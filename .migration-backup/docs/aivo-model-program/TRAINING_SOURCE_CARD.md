# Training-Source Card — rights evidence and the signed approval registry (CC-11)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Contract:** `@aivo/curriculum-source-contract` — `src/training-source-card.ts`
  (types, issue-list validator, hierarchy, suggestion, gates) and the generated
  artifact `schemas/TrainingSourceCard.schema.json` (+ `SourceCardDecisionEvent.schema.json`).
- **Python twin:** `ml/src/aivo_ml/corpus/source_cards.py` — validates against the
  **same** schema file, restates every rule, signs/verifies decisions. Parity is
  pinned by `ml/tests/fixtures/source-cards/expected.json` (produced by the TypeScript
  reference, reproduced by the Python suite value for value) and by
  `SOURCE_CARD_CLASSIFICATIONS_DIGEST` in both packages and the service.
- **Registry:** migration `0250_training_source_cards` (tables
  `training_source_cards`, `training_source_card_decisions`, column
  `training_campaigns.contains_revoked_source`, manifest-gate trigger) +
  `model-serving-svc` routes `routes/source_cards.py`.
- **CLI (offline):** `python ml/scripts/source_cards.py {validate|import|export} …`
- **Consoles:** `/platform/intel/licenses` (rights inventory), `/platform/intel/review`
  (review queue), `/platform/intel/sources` (linked cards in the source drawer).
  Read-only: decisions are recorded through the signed governed API.

Everything here fails closed. A missing fact is a blocker, never a default grant;
`unclear` is never `permitted`; automation suggests, humans decide, and a decision
can only **narrow** what the evidence allows.

## 1. What a card is

One card describes exactly one **source, document, page/item, or embedded asset**
at an **exact edition/version**, with the immutable evidence that supports every
rights fact on it. Cards form a hierarchy (`collection → document → page_or_item →
embedded_asset`) through `parentSourceId`/`parentVersion`.

| Field group | Fields | Notes |
|---|---|---|
| Identity | `cardContractVersion` (`"1.0.0"`), `sourceId` (lowercase slug), `version` (exact edition), `level`, `parentSourceId?`, `parentVersion?`, `title` | `(sourceId, version, evidenceDigest)` is the idempotent import key. |
| Authority + owner | `authority.name`, `authority.kind` (closed: curriculum authority types + `open_educational_publisher`, `research_institution`, `commercial_publisher`, `nonprofit_organization`, `community_platform`, `individual_author`, `aivo_internal`), `rightsOwner` | Who publishes vs who owns the rights. |
| Jurisdiction + language | `jurisdictionPath` (broadest first, e.g. `["GB","ENG"]`), `language` (BCP-47), `additionalLanguages?` | |
| URLs | `sourceUrl` (https), `assetUrl` (https; required below collection level) | No credentials, ever. |
| Retrieval evidence (immutable) | `retrievalEvidence.{retrievedAtUtc, httpStatus, finalUrl, etag?, lastModified?, contentSha256, contentLength?, mediaType?, evidenceObjectRef{uri, sha256}}` | `evidenceObjectRef` is an object-store **reference** (URI + digest) — never bytes, never `data:` URIs, never credentials/query tokens. |
| Licence | `licence.{identifier, name?, url, snapshot{sha256, retrievedAtUtc, evidenceObjectRef}, termsEffectiveFrom?, termsEffectiveUntil?, agreementReference?, commercialUse, modelTraining, redistribution, attribution, attributionText?, shareAlike, noDerivatives, trademarkRestrictions, robotsOrApiTerms{status, url?, snapshotSha256?, note?}}` | `snapshot.sha256` is the digest of the **verbatim** licence text. Permissions are `permitted / prohibited / unclear`; obligations `required / not_required / unclear`; restrictions `applies / does_not_apply / unclear`. Identifiers are a closed list (SPDX ids + `custom-terms`, `aivo-owner-attestation`, `commercial-grant`, `rights-not-established`, `unknown`). |
| Privacy | `privacy.{childData, personalData, note?}` (`none / possible / present`) | |
| Third-party material | `thirdPartyExclusions[]{description, scope?, licenceIdentifier?, status: excluded / unresolved, sourceId?}` | Use `[]` when none was found. `sourceId` names the descendant card the exclusion is about, so two borrowed components under one licence identifier can be told apart (the normaliser links by `sourceId` first, by `licenceIdentifier` only when exactly one descendant carries it). |
| Automation (suggestion only) | `automation.{extractor, extractedAtUtc, discoveredBy, suggestedClassification, issues[]}` | `issues` is a closed vocabulary; `suggestedClassification` must equal what the evidence supports (`validate --strict` refuses overstatement). |
| Review posture | `review.{reviewer?, reviewedAtUtc?, expiresAtUtc?, rationale?}` | Opaque ids only — no emails. Use `{}` before review. |
| Decisions | `decisions[]` — append-only **signed** events | `[]` on discovery output. See §4. |

### Contradictions that fail validation
- an `-NC` licence typed as `commercialUse: permitted` or `modelTraining: permitted`;
- an `-ND` licence typed as `modelTraining: permitted`, or without `noDerivatives: applies`;
- `custom-terms` / `rights-not-established` / `unknown` typed as `modelTraining: permitted`;
- `commercial-grant` without `agreementReference`; `termsEffectiveUntil <= termsEffectiveFrom`;
- a `collection` with a parent; a non-collection without `assetUrl`;
- unknown issue codes, unknown classifications, unsigned decisions, e-mail addresses as reviewer ids.

## 2. Classification vocabulary (closed)

`TRAINING_CANDIDATE` · `REFERENCE_OR_RAG_ONLY` · `KT_POLICY_RESEARCH_CANDIDATE` ·
`EVALUATION_ONLY` · `HOLD_RIGHTS_UNCLEAR` · `REJECTED`

- Only `TRAINING_CANDIDATE` passes the **generative training** gate; `kt_policy_research`
  additionally admits `KT_POLICY_RESEARCH_CANDIDATE`.
- `REFERENCE_OR_RAG_ONLY` and `EVALUATION_ONLY` **never** pass the training gate
  (test: `test_reference_and_evaluation_only_never_pass_training_gate`).
- Automation only ever suggests `TRAINING_CANDIDATE`, `HOLD_RIGHTS_UNCLEAR` or `REJECTED`;
  the purpose-only classifications are human decisions.

Suggestion rule (`suggestClassification`): any hard blocker ⇒ `REJECTED`, except
holdable ones (rights-not-established, unresolved identifier, expiry, missing
evidence, unresolved third-party) ⇒ `HOLD_RIGHTS_UNCLEAR`; any `unclear` fact ⇒
`HOLD_RIGHTS_UNCLEAR`; otherwise `TRAINING_CANDIDATE`.

Hard blockers: missing retrieval/licence evidence, non-2xx retrieval, rights not
established, unresolved identifier, model training prohibited, noncommercial,
no-derivatives, expired / not-yet-effective terms, personal data present,
unresolved third-party material, robots/API terms that forbid retrieval.
Obligations (attribution, share-alike, redistribution prohibited) are carried
forward on the manifest, not blockers.

## 3. Hierarchy — the narrowest applicable licence or exclusion wins

`effectiveRights(card, ancestors)` takes the narrowest value of every rights field
across the card and all its ancestors (`prohibited < unclear < permitted`,
`applies < unclear < does_not_apply`, `present < possible < none`). Consequences:

- a wrapper licence can **never** widen an item — an "all rights reserved" figure inside
  an OGL document stays prohibited (`test_conflicting_child_item_licence`);
- an ancestor's revocation or restriction reaches every descendant;
- **collection-level permission cannot launder an ineligible item**: a collection is
  eligible only if every known descendant is itself eligible **or explicitly excluded
  by id** (`excludedSourceIds` on the rights record / `license_snapshot.excludedSourceIds`
  on the training source) — `test_collection_cannot_launder_ineligible_item`;
- a permissive item inside a restrictive wrapper must be carded as an independent
  **root** card with its own evidence; the hierarchy never widens rights;
- the hierarchy must be **resolved**: a card naming `parentSourceId[@parentVersion]` whose
  parent is not a current card in the registry (never imported, ambiguous — several
  current editions and no `parentVersion` — or another edition) cannot be **granted**
  (`hierarchy:parent-missing:<id>` / `hierarchy:parent-version-mismatch:<id>@<ver>` from
  `hierarchyBlockers` / `hierarchy_blockers`, refused by `decisionBlockers` for
  `TRAINING_CANDIDATE` / `KT_POLICY_RESEARCH_CANDIDATE`) and can never pass the gate
  (DB: `parent-missing:<id>[@<ver>]` / `parent-ambiguous:<id>` from
  `training_source_card_ineligibility`, which also folds every ancestor's verdict in as
  `ancestor:<id>:<reason>`). Narrowing decisions never need the parent
  (`test_unresolved_parent_refuses_grant_decisions_and_the_training_gate`,
  `test_unresolved_parent_never_passes_decide_or_the_manifest_gate`).

## 4. Decisions — append-only, signed, attributable, revocable

Automation writes `automation.*`. Humans record **decision events**
(`classify` / `revoke`) that are:

- **signed** with the training-receipt HMAC keyring (`AIVO_TRAINING_RECEIPT_KEY_V<N>`,
  environment only, never committed) using `aivo_ml.acquisition.receipts.sign_document`;
  no key ⇒ no decision (`test_decision_signing_fails_closed_without_key`);
  tampering or re-attribution is detected (`test_decision_signature_is_verified_and_tamper_is_detected`);
- **bound to the card digest** the reviewer saw (`cardDigest` = sha256 of the card
  facts, i.e. everything except `review` and `decisions`); a decision over different
  facts is stale and ignored;
- **attributable** (`decidedBy` uuid, `decidedByRole`), **dated**, with a **rationale**
  and optional `expiresAtUtc` (an expired decision stops being effective — in the
  Python/TS `derivedCardState`, in the DB's `training_source_card_ineligibility`, and
  therefore at the manifest gate: `test_expired_decision_is_not_effective_and_review_reopens`,
  `test_expired_grant_and_expired_terms_never_pass_the_manifest_gate`);
- **bound to the session identity** on the governed human path: the platform-admin BFF
  forwards `x-aivo-user` and `x-aivo-active-role` (= `session.role`, an `@aivo/security`
  `Role` value validated against `PLATFORM_ADMIN_ROLES`) from the validated session; the
  service requires `actorId` = that user and `actorRole` = the reviewer seat that wire
  role carries — `PLATFORM_ADMIN` → family `super` → `platform-admin`, `SECURITY`
  (Security & Trust) → family `security` → `legal-compliance`, exactly
  `lib/rbac/roles.ts platformRoleFromWire` ∘ `lib/rbac/intel.ts FAMILY_TO_INTEL`; every
  other family (`DEVOPS`, `ENGINEERING`, `SUPPORT`, …) and any display label such as
  `PLATFORM_SECOPS` (`ROLES.security.short`, never on the wire) → 403. The map is
  DERIVED from those files by `test_wire_role_map_mirrors_the_platform_admin_rbac_sources`
  so it cannot drift. A body can neither decide as somebody else nor claim a seat the
  session does not hold (`test_bff_wire_role_dialect_and_session_user_binding`);
- **narrowing only**: `TRAINING_CANDIDATE` / `KT_POLICY_RESEARCH_CANDIDATE` are refused
  while the evidence carries any hard blocker or `unclear` fact
  (`decision-contradicts-evidence:<code>`) or while the card's declared parent is
  unresolved (§3); ambiguity is resolved by a **new evidence version**, never by an
  override;
- **two-person**: a `TRAINING_CANDIDATE` grant needs **two distinct** approvers whose
  role is in `RIGHTS_REVIEWER_ROLES` (`legal-compliance`, `platform-admin` — the
  platform-admin intel `license.decide` seats); other roles are refused for every
  decision (`test_cross_tenant_operator_authorization_refused`);
- **self-approval refused**: the discoverer (`automation.discoveredBy`) and the importer
  can never decide the card (`test_self_approval_refused`);
- **revocable**: a `revoke` event is terminal for that revision and propagates
  (§6); a card revoked through its ancestor is equally terminal — sticky, no
  re-derivation, no further decisions.

Derived registry state: `awaiting_review → pending_second_approval → decided`,
`superseded` (a newer revision exists), `revoked`.

## 5. Idempotent import and versioning

Import key = `(sourceId, version, evidenceDigest)` where
`evidenceDigest = sha256({contentSha256, licenceSnapshotSha256, robotsSnapshotSha256,
termsEffectiveFrom, termsEffectiveUntil, licenceIdentifier})`.

- identical evidence ⇒ `duplicate` — nothing changes, decisions intact
  (`test_duplicate_import_idempotent`);
- **new bytes or new terms** for the same `(sourceId, version)` ⇒ a new revision;
  the previous revision becomes `superseded`, its decisions do not carry over, and
  review **re-opens** (`test_changed_terms_create_new_version_and_reopen_review`);
- a new `version` (edition) is a distinct card.

The DB enforces the same rules (`training_source_cards_identity_uq`,
`training_source_cards_current_uq`, append-only trigger on decisions,
`training_source_cards_eligible_ck`) and makes the card **facts immutable in place**:
`training_source_cards_facts_immutable` (BEFORE UPDATE) refuses any change to
`source_id`, `version`, `revision`, `level`, `parent_*`, `evidence_digest`, `card_digest`,
`card`, `suggested_classification`, `discovered_by`, `imported_by`, `imported_at`; only
the derived registry columns (`state`, `classification`, `training_eligible`,
`revoked_at`, `superseded_by`, `updated_at`) are writable. A decision therefore always
binds to facts that can never be edited under it
(`test_card_facts_are_immutable_at_the_db_layer`).

## 6. Gates and revocation propagation

| Gate | Where | Rule |
|---|---|---|
| Raw-zone download | `raw_zone_download_blockers` — **HOLD: not yet wired to a downloader.** Nothing in the repository calls it before a fetch today; `ml/scripts/acquire_licensed_corpus.py` (the only corpus downloader) predates the registry and is listed as a documented exemption in `test_planted_defect_every_corpus_fetcher_consults_the_raw_zone_gate`, which FAILS the moment any other module fetches corpus bytes without importing the gate. CC-23/24 (acquisition ledger) must route every fetch through it and delete the exemption. | complete card + a policy decision; HOLD / REJECTED / undecided / revoked and robots/API-forbidden sources may not be fetched. |
| Training manifest (ml) | `release_gates.release_dataset(..., source_cards=…)` | every **real-origin** manifest source needs a decided, unrevoked, unexpired `TRAINING_CANDIDATE` card chain (`SourceRights.source_card_id/version`); ineligible descendants must be listed in `excluded_source_ids`; no ledger ⇒ refused; synthetic sources stay governed by `provenance.py`. Adds `sourceCardGateReport` to the release bundle. |
| Training manifest (DB) | trigger `training_source_card_manifest_gate` on `training_dataset_manifest_sources`, over `training_source_card_ineligibility(card_id, at)` | an **external-class** training source (`open_license`, `commercial_grant`, `synchronized_curriculum`) must (a) name `provenance.sourceCardId/sourceCardVersion` **and be bound to that card**: `provenance.url` = the card's `sourceUrl`/`assetUrl`, `licenseSnapshot.textSha256` = the card's `licence.snapshot.sha256`, `provenance.contentSha256` = the card's `retrievalEvidence.contentSha256` (naming somebody else's decided card is not evidence — `test_source_binding_prevents_laundering_through_an_unrelated_card`); (b) the card and every ancestor must be **live-eligible at `now()`**: hierarchy resolved (`parent-missing` / `parent-ambiguous` otherwise), unrevoked, terms window open (`termsEffectiveFrom ≤ today ≤ termsEffectiveUntil`), latest unexpired classify event bound to the current card digest is `TRAINING_CANDIDATE` with ≥ 2 distinct authorized reviewers, and the same holds recursively for every ancestor (`ancestor:<id>:<reason>`) — the frozen `state/training_eligible` columns are necessary, never sufficient, so a grant that lapsed (decision `expiresAtUtc` or terms) or was appended out of band on an orphaned card is refused even though the columns still say eligible (`test_expired_grant_and_expired_terms_never_pass_the_manifest_gate`, `test_unresolved_parent_never_passes_decide_or_the_manifest_gate`); (c) every descendant **of that edition** (a child naming `parent_version` belongs to that edition only; a child naming none is claimed by every edition) must be live-eligible or listed in `license_snapshot.excludedSourceIds`. The gate is in the database so no build route can bypass it. |
| Decision | `decision_blockers` | see §4. |

Revocation (`POST …/source-cards/{id}/revoke`, or `SourceCardLedger.decide(kind="revoke")`)
is **edition-exact**: the revision becomes `revoked`, every descendant card **of that
`(sourceId, version)`** is revoked — **sticky**: a descendant revoked through its ancestor
carries no revoke event of its own (`revokedViaAncestor = <id>@<version>`), its own
events never re-derive it to `decided`, and no further decision is accepted on it
(`test_propagated_revocation_is_sticky`, `test_revocation_inherited_from_an_ancestor_is_sticky`) — and each
`training_sources` row bound to that card (`provenance.sourceCardId` **and**
`sourceCardVersion`) or to a revoked descendant walks the 0214 tombstone path — revocation
row, `tombstoned=true`, live grants revoked, `training_dataset_manifests.contains_revoked_source`,
and now `training_campaigns.contains_revoked_source` with a `training_campaign_events`
entry (`test_revocation_propagation`, `test_revoke_propagates_through_0214_tombstone_path`).
Another edition of the same source id, the cards under it and the sources bound to it are
untouched (`test_revocation_is_edition_exact`, `test_revocation_is_edition_exact_across_bound_sources`).

## 7. APIs (model-serving-svc, `/api/model-serving` prefix)

| Method + path | Auth | Purpose |
|---|---|---|
| `GET /model-program/source-cards?state=&classification=&source_id=` | read | list (summary columns, decision counts, `training_eligible` (recorded) + `training_eligible_now` / `ineligibility_reason` (live, from `training_source_card_ineligibility(id, now())` — self **and** ancestors; descendant exclusions are per registration)) |
| `GET /model-program/source-cards/{id}` | read | card + decisions (signature verification), effective rights, ancestors/descendants (edition-exact), gate blockers, `trainingEligibleNow` / `ineligibilityReason` — the STRICT verdict: false whenever the DB rule or any contract-gate blocker stands (a descendant that would need an explicit exclusion reads `contract-gate:descendant-ineligible-not-excluded:<id>:…`); a card is never reported eligible while a blocker is listed — plus `boundTrainingSources` (every 0214 source naming the card with its `bindingIssues`) |
| `POST /internal/model-program/source-cards/import` `{cards:[…], actorId}` | `program.govern` | idempotent import; a batch with any invalid card imports nothing (422 with per-card issues) |
| `POST /internal/model-program/source-cards/{id}/decide` `{actorId, actorRole, classification, rationale, cardDigestSeen, expiresAtUtc?}` | `program.govern` + reviewer role + session binding | signed classify event; 403 for unauthorized roles, role–session mismatch (`x-aivo-active-role` in either dialect: `PLATFORM_ADMIN`→`platform-admin`, `SECURITY`→`legal-compliance`, anything else — including the display label `PLATFORM_SECOPS` — refused) or `actorId` ≠ `x-aivo-user`; 409 with blockers (evidence, unresolved parent for grant-like decisions), superseded or revoked (terminal) |
| `POST /internal/model-program/source-cards/{id}/revoke` `{actorId, actorRole, reason}` | `program.govern` + reviewer role + session binding | signed revoke event + propagation |
| `POST /internal/model-program/source-cards/refresh` `{actorId}` | `program.govern` | re-derive every current card's recorded state at `now()` (lapsed decisions/terms flip `decided` → `awaiting_review`); idempotent; the periodic path — the gate and the reads are live regardless |

**Console actions.** `/platform/intel/licenses` (`LicensesCardsClient`) is the only operator UX
for decide / revoke: `GatedButton` (`license.decide` — Platform Admin, Legal/Compliance),
`IntelConfirmDialog` (impact, recovery, required reason = the signed rationale, typed
keyword `GRANT <sourceId>` / `REVOKE <sourceId>`), `bffMutate` through the platform BFF, which
attaches `x-aivo-user` + `x-aivo-active-role` from the validated session so the service
binds the event to the real operator; receipts carry the event id; the page re-reads the
registry afterwards. The console never records a decision itself.

The service imports `aivo_ml.corpus.source_cards` for every rule and loads the
schema artifact (`AIVO_SOURCE_CARD_SCHEMA` or the repo path); if either is missing
the write routes answer `503` — the registry never validates by itself.

## 8. CLI

```
python ml/scripts/source_cards.py validate <card.json | dir> [--strict] [--now RFC3339] [--json]
python ml/scripts/source_cards.py import   <card.json | dir> --registry registry.json [--imported-by ID]
python ml/scripts/source_cards.py export   --registry registry.json <out-dir>
```

Exit codes: `0` all good; `1` at least one invalid/rejected card (each problem is
printed with its JSON path, e.g. `$.licence.modelTraining:not-in-enum:'yes-please'
(allowed: permitted, prohibited, unclear)`); `2` schema/registry unavailable.
Discovery missions (CC-13 … CC-21) run `validate` on `evidence/cc-NN/source-cards/`.

## 9. Complete worked example

A document card under a decided collection. Hosts, digests and ids are synthetic;
the file is `ml/tests/fixtures/source-cards/gb-nc-2014-maths-ks1.json` (parent:
`gb-nc-2014-collection.json`; child: `gb-nc-2014-maths-ks1-figure.json`, a
third-party photograph whose own terms prohibit training — it is `REJECTED` and
must be excluded by id before the document or collection can enter a manifest).

```json
{
  "cardContractVersion": "1.0.0",
  "sourceId": "gb-dfe-nc-2014-maths-ks1",
  "version": "2014-09-01",
  "level": "document",
  "parentSourceId": "gb-dfe-nc-2014",
  "parentVersion": "2014-09-01",
  "title": "Mathematics programmes of study: key stage 1",
  "authority": { "name": "Fixture Authority (synthetic)", "kind": "national_ministry" },
  "rightsOwner": "Fixture Rights Owner (synthetic)",
  "jurisdictionPath": ["GB", "ENG"],
  "language": "en-GB",
  "sourceUrl": "https://fixture.example.invalid/collection",
  "assetUrl": "https://fixture.example.invalid/asset",
  "retrievalEvidence": {
    "retrievedAtUtc": "2026-08-30T10:15:00Z",
    "httpStatus": 200,
    "finalUrl": "https://fixture.example.invalid/gb-nc-2014-maths-ks1",
    "etag": "\"fx-gb-nc-20\"",
    "contentSha256": "<64 hex — sha256 of the retrieved bytes>",
    "contentLength": 4096,
    "mediaType": "text/html",
    "evidenceObjectRef": { "uri": "s3://aivo-rights-evidence-fixture/retrieval/gb-nc-2014-maths-ks1", "sha256": "<64 hex>" }
  },
  "licence": {
    "identifier": "OGL-UK-3.0",
    "name": "Open Government Licence v3.0",
    "url": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    "snapshot": { "sha256": "<64 hex — verbatim licence text>", "retrievedAtUtc": "2026-08-30T10:15:05Z",
                  "evidenceObjectRef": { "uri": "s3://aivo-rights-evidence-fixture/licence/ogl3", "sha256": "<64 hex>" } },
    "termsEffectiveFrom": "2014-09-01",
    "commercialUse": "permitted",
    "modelTraining": "permitted",
    "redistribution": "permitted",
    "attribution": "required",
    "attributionText": "Contains public sector information licensed under the Open Government Licence v3.0.",
    "shareAlike": "does_not_apply",
    "noDerivatives": "does_not_apply",
    "trademarkRestrictions": "does_not_apply",
    "robotsOrApiTerms": { "status": "does_not_apply", "url": "https://fixture.example.invalid/robots.txt", "snapshotSha256": "<64 hex>" }
  },
  "privacy": { "childData": "none", "personalData": "none" },
  "thirdPartyExclusions": [
    { "description": "Third-party photograph on page 12 (not Crown copyright)", "scope": "page:12/figure:2", "status": "excluded" }
  ],
  "automation": {
    "extractor": "source-card-extractor/1",
    "extractedAtUtc": "2026-08-30T10:16:00Z",
    "discoveredBy": "CC-14",
    "suggestedClassification": "TRAINING_CANDIDATE",
    "issues": ["licence.attribution_required", "third_party.excluded"]
  },
  "review": {},
  "decisions": []
}
```

After two distinct authorized reviewers decide, each appended event looks like:

```json
{
  "eventId": "scd-<uuid hex>",
  "kind": "classify",
  "sourceId": "gb-dfe-nc-2014-maths-ks1",
  "version": "2014-09-01",
  "cardDigest": "sha256:<hex of the card facts the reviewer saw>",
  "classification": "TRAINING_CANDIDATE",
  "decidedBy": "<reviewer uuid>",
  "decidedByRole": "legal-compliance",
  "decidedAtUtc": "2026-08-31T12:00:00Z",
  "rationale": "Reviewed the verbatim OGL v3 snapshot and the Crown-copyright notice.",
  "signature": { "alg": "hmac-sha256", "keyVersion": 1, "signer": "<reviewer uuid>", "signedAt": "2026-08-31T12:00:00Z",
                 "payloadSha256": "sha256:<hex>", "signature": "<64 hex HMAC>" }
}
```

## 10. Operator actions

- Set `AIVO_TRAINING_RECEIPT_KEY_V<N>` in the reviewer's shell / the service
  environment (never in Git); without it no decision can be recorded.
- Ship `packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json` with
  the model-serving image and point `AIVO_SOURCE_CARD_SCHEMA` at it (or keep the repo
  checkout); the service refuses imports without the artifact.
- Journal migration `0250` (orchestrator-owned `_journal.json`) and run
  `pnpm --filter @aivo/db run db:migrate`; roll back with
  `pnpm --filter @aivo/db run db:migrate:down` (hand-written reversible down).
- Schedule `POST /internal/model-program/source-cards/refresh` (e.g. hourly, with a
  `program.govern` credential) so the recorded `state`/`training_eligible` columns and
  the consoles follow lapsed decisions/terms. The manifest gate and every read are
  live regardless — the refresh is bookkeeping, not enforcement.
- **HOLD — governed human path through the console.** `/platform/intel/licenses`
  decide/revoke calls model-serving-svc through the platform BFF, which forwards the
  platform session bearer. model-serving-svc accepts a bearer only as a workload
  assertion granted in its trust document (`identity`/`dual` mode). Until the operator
  grants the platform-admin issuer the `program.govern` scope there (a CC-05 trust-document
  entry `{ "issuer": "<platform-admin issuer>", "subject": "<platform-admin subject>",
  "scopes": ["program.govern", "read"] }`), the console action is refused with 401 and
  decisions can only be recorded by a direct governed call carrying the same
  `x-aivo-user`/`x-aivo-active-role` headers. No repository-local test can prove the
  live trust grant; it is recorded as BLOCKED_REAL_ENV in `evidence/cc-11/verification.md`.
- **HOLD — licensed-corpus register.** `ml/datasets/licensed-corpus/training_sources.json`
  (eight Gutenberg/Wikipedia `open_license` records emitted by
  `ml/scripts/acquire_licensed_corpus.py`) carries no `provenance.sourceCardId/Version`,
  `provenance.url/contentSha256` or `licenseSnapshot.textSha256`, so it is **not
  registrable** under the card gate (fail closed, by design). A discovery mission must
  card those eight sources and the acquisition script must emit the binding fields
  before that corpus can enter a manifest again.
