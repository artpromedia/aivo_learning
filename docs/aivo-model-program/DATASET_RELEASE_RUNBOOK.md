# Dataset Release Runbook — Rights & Privacy Gates

- **Starting commit (Prompt 02 branch base):** `344982ecf089735ac07a3485b12c46a147fbeb77`
- **Code:** `ml/src/aivo_ml/corpus/rights.py` + `release_gates.py` (EXTENDS the
  existing corpus system — manifest.py remains the corpus of record; dedup.py
  and contamination.py do the similarity work).
- **Status:** gates implemented and proven on synthetic fixtures (27 tests).
  No real dataset has been released — no rights-cleared production corpus
  exists (`BLOCKED_REAL_ENV`/`HOLD` per the truth file).

## 1. The rights record (per source, mandatory)

Every corpus source must have a `SourceRights` row: source id · owner ·
origin · license or contractual grant · commercial-training permission ·
child-data status · consent/authorization basis · permitted purposes ·
retention rule · deletion rule · jurisdiction · reviewer · review date ·
source hash · included document hashes · excluded document hashes ·
revocation status — plus the structural flags the gates read
(pseudonymized-only, raw photographs, raw voice recordings, behavioral-history
granularity, copyrighted-textbook review state, unresolved deletion requests).

## 2. Fail-closed release gates

`release_dataset()` refuses (with the failure bundle preserved) on ANY of:

- missing rights record; rights-record shape defects;
- commercial-training permission not `granted` (`unclear` blocks);
- prohibited/revoked source (tombstones stay in the manifest as evidence);
- `model_training` absent from permitted purposes;
- child data without verified-parental-consent or school-authorization;
- **pseudonymized-only records — a pseudonymous learner ID alone is NOT
  de-identification**;
- direct identifiers (emails, phone numbers, SSNs, street addresses, DOBs);
- indirect learner identifiers (learner names/honorifics, learner PINs,
  student and district IDs, IEP document identifiers, diagnosis language,
  parent/care-team communications);
- exact behavioral histories; raw photograph / voice-recording references;
- unreviewed copyrighted textbook content;
- evaluation contamination / test-answer leakage (n-gram overlap against the
  held-out suite);
- unresolved deletion requests;
- unsigned release (no keyring) unless explicitly allowed for dev.

## 3. The eight release artifacts

Every run (released OR refused) produces: de-identification report (masked
excerpts only) · rights ledger · exclusion manifest · deduplication report ·
contamination report · memorization-risk report (labeled heuristic) · dataset
manifest · dataset receipt (signed; outcome `released` or `refused`).

## 4. Rules of the road

- All tests use SYNTHETIC fixtures; no real learner content may enter tests
  or committed artifacts (enforced by review + the identifier gates themselves).
- The QLoRA entry point refuses any dataset whose receipt is not a SIGNED
  `released` receipt with a matching manifest digest (`qlora.py`).
- The de-identification report masks every excerpt (`mask_excerpt`) — the
  report of a leak must not itself re-leak.

## 5. Release families, canonical seeding and disaster restore (CC-28)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Code:** `ml/src/aivo_ml/corpus/release_families.py` (families, storage
  identities, local object store, group-aware splits, the orchestrator over
  `release_dataset()`, verification, approvals), `release_gates.py` (the CC-28
  gate measurements, `not_run` blocks), `bill_of_data.py`, `seeding.py` +
  `canonical_client.py`, `restore.py`; CLIs `ml/scripts/release_dataset.py`
  and `ml/scripts/seed_canonical_stores.py`; registry migration
  `packages/db/drizzle/0256_dataset_release_families.sql` (+ hand-written
  down) and `model-serving-svc` routes `routes/dataset_releases.py`;
  console `/platform/intel/datasets` (release-family state, read-only).
- **Status:** machinery implemented and proven on a tiny SYNTHETIC fixture
  family end to end (`ml/tests/test_release_families_*.py`,
  `services/model-serving-svc/tests/test_dataset_releases_api.py`,
  `docs/aivo-model-program/evidence/cc-28/`); review round 1 closed four
  P1 gaps (seed plans bound to the signed receipt, deletion blocking
  activation and rollback, the five artifacts bound into the manifest and
  receipt, the local ledger verifying receipt signatures) — see §5.3.
  **No real dataset has been released — no approved, production-scale,
  licence-cleared corpus exists (truth file `realCorpusAvailability:
  HOLD`).** The authoritative object store and the model-serving-svc
  registry in a real environment are `BLOCKED_REAL_ENV` here (no store
  credentials, no service URL/credential).

### 5.1 The six families — one purpose each, never combined

| family | manifest kind | store / principal | key prefix | admitted card classifications | record kind |
|---|---|---|---|---|---|
| `curriculum_reference_graph` | `aivo.release.curriculum-reference-graph/1` | retrieval / `aivo-retrieval-index-rw` (+ro) | `retrieval-index/reference-graph/` | `REFERENCE_OR_RAG_ONLY`, `TRAINING_CANDIDATE` | `reference_graph_node` |
| `aivo_educore_sft` | `aivo.release.aivo-educore-sft/1` | training / `aivo-model-training-rw` | `released-shards/aivo-educore-sft/` | `TRAINING_CANDIDATE` | `sft_example` |
| `aivo_embed_pairs` | `aivo.release.aivo-embed-pairs/1` | training / `aivo-model-training-rw` | `released-shards/aivo-embed-pairs/` | `TRAINING_CANDIDATE` | `embed_pair` |
| `aivo_kt_event_sequences` | `aivo.release.aivo-kt-event-sequences/1` | interaction research / `aivo-interaction-research-rw` (+ro) | `interaction-research/kt-event-sequences/` | `KT_POLICY_RESEARCH_CANDIDATE`, `TRAINING_CANDIDATE` | `kt_event_sequence` |
| `aivo_policy_logged_decisions` | `aivo.release.aivo-policy-logged-decisions/1` | interaction research / `aivo-interaction-research-rw` (+ro) | `interaction-research/policy-logged-decisions/` | `KT_POLICY_RESEARCH_CANDIDATE`, `TRAINING_CANDIDATE` | `policy_logged_decision` |
| `evaluation_only_suites` | `aivo.release.evaluation-only-suite/1` | evaluation / `aivo-evaluation-registry-rw` (+ro) | `evaluation/released-suites/` | `EVALUATION_ONLY` | `evaluation_item` |

A request names exactly one family; a record of another kind, a manifest of
another family's kind, or a record whose `releasePurpose` differs is refused
BEFORE any gate (`IncompatibleRelease`). The interaction-research store is the
fifth identity in `aivo_ml.evals.registry.STORE_IDENTITIES` (one upstream
definition, re-exported here as `INTERACTION_RESEARCH_IDENTITY`), disjoint from
the other four by principal, prefix and credential name
(`store_separation_issues()`), so the generative training principal can never
read learner-interaction data (DATA_RIGHTS_PLAN §2.5). The manifest kind is covered by the corpus
manifest digest (`manifest.py: manifest_kind`; the default kind is not
serialised, so historical digests are unchanged).

### 5.2 Release-time verification and gates

`release_family()` re-runs, at release time: the provenance chain of every
record (card digest = the current card's digest, every decision signature
verifies, acquisition/extraction receipt digests are among the receipts on
hand), the card registry's revocation state, the licence terms window
(`terms.expired` / `terms.not_yet_effective` / `terms.no_effective_from`),
and then the gates, each a REAL measurement (`GateMeasurement`: status,
units examined, findings, method) folded into the ONE signed dataset
receipt through `release_dataset(extra_reports=…, extra_issues=…)`:
`provenance_digests`, `revocation_state`, `licence_effective_dates`,
`pii_identifiers` (direct + indirect), `child_data_policy`,
`item_level_rights`, `third_party_exclusion`, `exact_near_dedup`,
`benchmark_holdout_contamination` (eval items + CC-22 firewall; the keyed
registered index is `BLOCKED_REAL_ENV` without its key and blocks),
`answer_leakage`, `toxic_unsafe_content` (deterministic lexicon),
`memorization_risk` (heuristic, labelled), `language_/grade_/subject_/
jurisdiction_distribution`, `source_dominance` (per-source and per-slice
caps: authority, template family, generator, tutor), `ocr_quality`,
`train_eval_leakage`. A required gate that is absent, `not_run`, or examined
zero units BLOCKS; a `fail` blocks with the finding count.

Splits are assigned by connected component over source document, template
family, skill family and learner/tenant surrogate (never random rows), and
by time for interaction data (train strictly precedes validation; tenants
never span the split). Reference and evaluation releases have one split;
an evaluation release additionally refuses any overlap with the training
document hashes it is handed.

### 5.3 Storage, approvals, seeding

Shards are content-addressed JSONL (`shards.py: write_record_shard`),
written under `<prefix><dataset>/<manifest sha256>/<sha256>/<file>` behind
the family principal (write-once, digest-in-key, cross-family access
refused, a planted bit flip refused on read). The release manifest itself
is stored the same way, and so are the five release artifacts — bill of
data, attribution / share-alike bundle, known limitations, excluded-source
ledger, dataset card (`bill_of_data.py: build_release_artifacts`): they
are built INSIDE `release_family()` before the manifest is finalised,
their canonical bytes are content-addressed into the store, and their
digests sit in the release manifest (`artifacts`, so the manifest digest
the approvers sign covers them) and in the signed receipt. `verify`
re-hashes them in the store and in the release directory
(`<name>:artifact-digest-mismatch-in-release-dir`), `restore` rebuilds
them from the store, and an edited artifact is refused as a whole. A
signed receipt names the local store by a digest of its location, never
by an absolute path. Only METADATA is seeded: `build_seed_plan()` refuses
content-shaped keys; migration 0256's `dataset_release_has_content_key`
guard and the API validators refuse them again.

Approvals: `legal_rights` + `educational_data`, two distinct people, neither
the releaser, each a signed document over the exact release-manifest digest
(which covers the shard refs, gate summary, source refs AND the five
artifact digests) and reports digest they reviewed
(`ml/scripts/release_dataset.py approve`). **Honest limitation:** an
approval is HMAC-signed with the SAME shared receipt key
(`AIVO_TRAINING_RECEIPT_KEY_V<N>`) the releaser and the registry use — the
signature proves possession of that key and the integrity of the digests
seen, not the approver's identity; the approver id is attested by the
operator process / proxying surface that runs `approve`, and distinctness
and no-self-approval are enforced on those ids. Anyone holding the shared
key could mint both kinds for two arbitrary ids; per-approver signing keys
(key version bound to the approver) are a follow-up, and every release's
`known-limitations.json` records this (`approval-signing-shared-key`).
Activation needs both (CLI, local
ledger, API and the 0256 status-gate trigger all enforce it — the trigger
also counts two approval kinds from two distinct people).

```
python ml/scripts/release_dataset.py release --request R.json --records RECORDS.jsonl \
    --rights RIGHTS.json --manifest MANIFEST.json --cards CARDS/ --receipts RECEIPTS/ \
    --eval-items EVAL.jsonl --store local:/srv/aivo-release-store --out /srv/aivo-releases
python ml/scripts/release_dataset.py verify   --release DIR --store local:…
python ml/scripts/release_dataset.py approve  --release DIR --kind legal_rights --approver <id> --rationale "…"
python ml/scripts/release_dataset.py approve  --release DIR --kind educational_data --approver <other id> --rationale "…"
python ml/scripts/seed_canonical_stores.py seed --release DIR --canonical model-serving --actor <uuid>
python ml/scripts/seed_canonical_stores.py activate --release-id <family/dataset/version> --canonical model-serving --actor <uuid>
python ml/scripts/seed_canonical_stores.py rollback --release-id <…> --reason "…" --canonical model-serving --actor <uuid>
python ml/scripts/seed_canonical_stores.py tombstone-source --source-card-id <id> --version <v> --reason "…" --canonical model-serving --actor <uuid>
python ml/scripts/seed_canonical_stores.py propagate-deletion --release DIR --record-hashes HASHES.txt --reason "…" --canonical model-serving --actor <uuid>
python ml/scripts/release_dataset.py restore  --receipt release-receipt.json --store local:… --out DIR
```

**Release clock.** `release` uses the SYSTEM clock for the licence
effective-date re-check, the card-state derivation, `releasedAt` and the
split salt; `now` in the request document is refused (exit 2). A replay or
dev run passes `--clock-override <iso>` (or `AIVO_RELEASE_CLOCK_OVERRIDE`);
the override is RECORDED as `clockSource: override` in the signed manifest
(covered by the digest both approvers sign) and in the signed receipt, the
known limitations name it (`release-clock-override`), and every canonical
store refuses to seed, activate or roll back onto such a release unless its
own dev posture is set — `--allow-clock-override` for the local ledger,
`AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE=1` on the service (never a client
flag). A `wall-clock` claim whose `now` is not within 15 minutes of the
system clock is refused at release time (`clock-override-unmarked`).

**Predecessor / rollback target.** `previousReleaseId` must name a SEEDED
release of the SAME family and dataset (`<family>/<dataset>/<version>`,
never the release itself): refused at release time, at seed time by both
stores (even for a plan whose receipt was re-signed with the key), and by
the 0256 `dataset_release_previous_gate` trigger when the routes are
bypassed. `rollback` re-checks that the target is of the release's own
family and dataset and that no other release of the dataset is active, so
a rollback can never cross families or leave two active releases.

A seed plan is BOUND to the signed receipt: it carries the release
manifest, which must hash to the digest the receipt signs, and every fact
it repeats — family, manifest kind, prefix, manifest key, digests, every
shard (key, digest, size, count, split), every index, the record count
(the receipt's shard total), the artifact refs, releaser, time, gate
summary, source refs, split counts — must equal the manifest / the
receipt (`seeding.receipt_binding_issues`; the service twin
`validate_release_seed`; migration 0256's receipt-binding and
manifest-binding CHECKs, the shard / index receipt-binding triggers and a
deferred completeness trigger). A shard, count, gate summary or reports
digest the receipt does not vouch for is refused everywhere and the
registry row is persisted FROM the receipt and manifest. Both canonical
stores verify the receipt signature with the keyring — the local ledger
is `BLOCKED_REAL_ENV` without `AIVO_TRAINING_RECEIPT_KEY_V<N>` exactly as
the service answers 503 — and RECOMPUTE the seed digest over the plan's
facts (everything but the digest, the actor and the approvals); a declared
digest that is not the plan's is refused.

Seeding is idempotent on `(releaseId, seedDigest)`: a re-seed with the same
facts is a no-op that records any approval not yet on the row (approve
late, re-seed, activate); a different signed release claiming the same
release id is a conflict, never an overwrite. Rollback re-activates the
previous release. A release with deleted records or a revoked source
NEVER goes (back) into service: activation refuses it, it is never a
rollback target, and the 0256 status gate refuses the transition even
when the routes are bypassed — a re-release without the revoked / deleted
records is the only way back. Revoking a source card tombstones every
release resting on it — one edition, or every edition with `--version
'*'`, and with `--cards CARDS_DIR` every descendant card too (the CC-11
ancestry is edition-exact, so descendants are separate targets) — flags
its consumers and raises `training_campaigns.contains_revoked_source` on
bound campaigns (`dataset_release_tombstone_source()`); deletion
propagation flags the releases holding the records and their consumers.
Disaster restore rebuilds a release — manifest, shards, indexes and the
five artifacts — from its signed receipt alone and refuses as a whole on
any missing or corrupt object.

### 5.4 Real-environment items (operator)

- Authoritative object store: `--store` other than `local:` needs the
  per-store credentials named in `RELEASE_STORE_IDENTITIES`
  (`AIVO_TRAINING_OBJECT_STORE_*`, `AIVO_RETRIEVAL_OBJECT_STORE_*`,
  `AIVO_INTERACTION_OBJECT_STORE_*`, `AIVO_EVALUATION_OBJECT_STORE_*`) — run
  from the operator workstation that holds them (`BLOCKED_REAL_ENV` here).
- model-serving-svc registry: `--canonical model-serving` needs
  `AIVO_MODEL_SERVING_URL` + `AIVO_MODEL_SERVING_SERVICE_TOKEN` and
  `AIVO_RELEASE_ACTOR_ID`; migration 0256 must be journaled and applied.
- Signing / verification key: `AIVO_TRAINING_RECEIPT_KEY_V<N>` on the
  operator workstation — without it `release` and `approve` refuse, and
  `seed` refuses even against the local ledger (`BLOCKED_REAL_ENV`); the
  service answers 503.
- Clock: `AIVO_RELEASE_CLOCK_OVERRIDE` (release CLI, dev / replay only) and
  `AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE=1` (registry dev posture) are
  never set in production; a production release is wall-clock.
- Registered evaluation index: `--evaluation-index` needs
  `AIVO_EVALUATION_FINGERPRINT_KEY_V<N>` (CC-22); without it the
  contamination gate is `not_run` and blocks.
- A production release needs an approved corpus: none exists (HOLD).
- Raw material: every snapshot a release rests on is landed by the rights-gated
  downloader (CC-24) — signed plan, CC-11 raw-zone gate, write-once content-addressed
  landing zone, signed acquisition receipt. See `ACQUISITION_RUNBOOK.md`.
