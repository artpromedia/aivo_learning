# AIVO Model Program — `aivo-embed` Runbook (CC-31)

- **Audited base:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Scope:** training, qualification, indexing, signing, shadow comparison and rollback of the
  curriculum-retrieval embedding model `aivo-embed` — a SEPARATE artifact with its own release and
  evaluation gates, never hidden inside EduCore.
- **Status vocabulary:** `PASS`, `FAIL`, `HOLD`, `BLOCKED_REAL_ENV`, `NOT_APPLICABLE`. A CPU run over a
  tiny fixture proves the machinery; it is **never** a PASS for a GPU / production gate.
- **Program truth at the time of writing:** no approved base/encoder (`APPROVED_BASE_MODELS` is empty),
  no released production-scale `aivo_embed_pairs` manifest (CC-28 machinery only), no GPU, no RunPod,
  no object-store or registry credential, no signing key outside test processes. Everything that needs
  one of those is **HOLD** or **BLOCKED_REAL_ENV** below, with the exact operator command.

Code: `ml/src/aivo_ml/embed/` (`pairs.py`, `hard_negatives.py`, `trainer.py`, `evaluate.py`,
`index_builder.py`, `artifact.py`, `shadow.py`), CLI `ml/scripts/train_embed.py`, the curriculum
retrieval owner's contract twin `services/curriculum-svc/src/curriculum_svc/embed_shadow.py`, tests
`ml/tests/test_embed_*.py` and `services/curriculum-svc/tests/test_embed_shadow.py`, synthetic
fixtures `ml/tests/fixtures/embed/`.

## 0. Invariants this runbook enforces in code

| invariant | where enforced | proof |
|---|---|---|
| Inputs are ONLY a CC-28 released `aivo_embed_pairs` manifest (family `aivo_embed_pairs`, manifest kind `aivo.release.aivo-embed-pairs/1`, purpose `model_training`) read through CC-28's own verification (receipt signature, every shard re-hashed, both approvals, record index) | `pairs.load_released_pairs` → `verified_release_records` | `test_embed_pairs.py::test_released_pairs_load_only_through_the_verified_release`, `::test_a_corrupted_shard_a_forged_receipt_or_a_missing_approval_loads_nothing`, `::test_a_wrong_family_is_refused_by_name` |
| Every pair is bound to source card (id, version, digest), rights source, release id/purpose and the classification the release recorded; uses are DERIVED (`allowed_uses`), never declared | `pairs.EmbedPair`, `use_blockers` | `::test_uses_are_derived_from_classification_family_and_purpose_never_declared` |
| Reference-only content (`REFERENCE_OR_RAG_ONLY`, family `curriculum_reference_graph`, purpose `reference_retrieval`) is permitted for `index` / `eval` only and refused for `train` by name | `pairs.CLASSIFICATION_USES`, `FAMILY_USES`, `USE_RELEASE_PURPOSES`, `load_released_reference_nodes` | `::test_reference_only_content_is_refused_for_training_and_permitted_for_retrieval`; `test_embed_trainer.py::test_reference_only_content_a_wrong_use_and_an_unapproved_base_refuse_the_run` |
| Positive pairs only from reviewed standards, skill-graph alignments, learning objectives, approved explanations and CC-26 `reviewed_approved` crosswalks with a learner-facing relation; candidates, rejected mappings, draft explanations and unreviewed translations are refused; language / authority metadata are preserved verbatim | `pairs.build_positive_pairs` | `::test_positive_pairs_come_only_from_reviewed_nodes_and_reviewed_crosswalks`, `::test_a_draft_explanation_or_an_unreviewed_translation_is_refused`, `::test_language_and_authority_metadata_are_preserved_verbatim` |
| Hard negatives (nearby grade, same label / different depth, wrong authority, wrong version, prerequisite vs target, multilingual false friend) are mined deterministically from the graph + reviewed CC-26 records; a candidate contributes nothing. Every negative is BOUND to its node's source card (id / version / digest), rights source, classification, family and release purpose, and the miner applies the same `train` use check a positive gets — a reference-only / undecided / wrong-family node is refused as negative material and named in the mining report; the trainer re-checks every negative it is handed and refuses the run on any blocker | `hard_negatives.mine_hard_negatives`, `HardNegative`, `hard_negative_use_blockers`; `trainer.train_embedder` | `test_embed_hard_negatives.py` (11 tests incl. `::test_planted_reference_only_nodes_are_refused_as_negatives_and_recorded`, `::test_a_forged_negative_without_a_binding_is_refused_by_name`); `test_embed_trainer.py::test_a_reference_only_or_unbound_negative_refuses_the_run`; CLI `train-dry-run-reference-only-nodes-refused.json` |
| That binding is VERIFIED against the release, never self-declared: mining for `train` requires a `ReleaseBinding` built from the verified manifest + records (card rows with `cardDigest` / `rightsSourceId` / `classification`; released nodes with authority, edition, language and the texts the release carries for them). A node from a card the manifest does not name, a forged digest, a rights source or classification the manifest did not record, a node id the release never carried, or a released node with altered text / edition / language is refused BY NAME (`card-not-in-release`, `card-digest-not-released`, `rights-source-not-released`, `classification-not-released`, `node-not-in-release`, `node-not-released-under-card`, `text-not-released`, `authority-version-not-released`, `language-not-released`) in the plan; the trainer re-derives the same check for every negative it is handed and refuses the run. The nodes file supplies graph STRUCTURE only — it can never put text in front of the model | `pairs.ReleaseBinding` (`from_pair_set`, `card_issues`, `node_issues`, `release_issues`); `hard_negatives.node_release_issues`, `hard_negative_release_issues`, `mine_hard_negatives(binding=…)`; `trainer.train_embedder` | `test_embed_hard_negatives.py::test_a_node_from_a_card_in_no_release_is_refused_as_negative_material_by_name`, `::test_a_released_node_with_altered_text_or_metadata_is_refused`, `::test_mining_for_training_without_a_verified_release_binding_is_refused`; `test_embed_trainer.py::test_a_forged_negative_from_an_unreleased_card_refuses_the_run`; `test_embed_pairs.py::test_the_release_binding_states_only_what_the_verified_release_says`; CLI `train-dry-run-forged-card-node-refused.json` |
| The released pair record carries both node surfaces (`content.anchorSurface` / `positiveSurface`) and the positive's own skill family (`positiveSkillFamily`), so a negative's or an index entry's text is checkable as RELEASED text and BOTH sides of a pair take part in the disjoint split; a record whose positive names a card absent from `sourceRefs` is refused (`positive-card-not-in-release`, never inheriting the anchor's classification) and a record missing from the record index refuses the release (`record-index-missing-record`) | `pairs.EmbedPair`, `load_released_pairs`, `verified_release_records`; `trainer._keys` | `test_embed_pairs.py::test_a_positive_card_absent_from_the_release_is_refused_never_inherited`, `::test_a_record_missing_from_the_record_index_refuses_the_release`; `test_embed_trainer.py::test_validation_split_is_disjoint_on_source_authority_skill_and_template` (planted cross-family positive) |
| The retrieval corpus is DERIVED from verified releases — every released standard-side anchor node of the pair release (its released surface, authority, edition, language, grade band, subject, card row) plus every node of a released `curriculum_reference_graph` loaded for the `index` use — never from an operator entries file. `build_index` REQUIRES the binding and refuses by name any entry the release does not confirm (`IndexEntriesRefused`); the classification the RELEASE recorded must permit `index` (reference-only content is indexable, an evaluation-only or undecided card is not); the entry table records each entry's release id / card / classification and the manifest records `entryReleases`; a loaded table with an unbound row is refused | `evaluate.released_index_entries`, `index_entry_issues`, `IndexEntry` binding fields; `index_builder.build_index(binding=…)`, `load_index`; CLI `evaluate --reference-release` | `test_embed_evaluate.py::test_index_entries_are_derived_from_verified_releases_and_forged_entries_are_refused`, `test_embed_index_artifact.py::test_build_refuses_a_config_bound_to_another_model_or_corpus_and_needs_a_key`, `::test_index_is_signed_bound_to_the_model_and_searchable`; CLI `evaluate.json` (`indexEntries.entriesByRelease`), `fixture-run/snapshot-digests.json` |
| Every mined negative that survives the held-out and rights checks enters the loss (`per_pair` caps each KIND at mining time); telemetry records the DISTINCT negatives used per kind, the kinds actually used, occurrences, and what was dropped and why — the recorded policy is what trained | `trainer.select_training_negatives`, telemetry `batchConstruction` | `test_embed_trainer.py::test_every_mined_kind_reaches_the_loss_and_telemetry_records_what_trained` |
| Validation split is DISJOINT on source card, authority, skill family and template family; an entangled set is refused, never split by row. The disjointness covers the HARD NEGATIVES: a negative whose node belongs to a held-out group is dropped before the loss (counted per field in `batchConstruction.hardNegativesDroppedHeldOut`; `split.hardNegativesDisjoint` must be true) — the weights never see held-out text. CC-28's record-index split is recorded as superseded (`split.releasedSplit`) with the count of released-`validation` rows that trained | `trainer.disjoint_split`, `select_training_negatives`, `negative_leakage_issues` | `test_embed_trainer.py::test_validation_split_is_disjoint_on_source_authority_skill_and_template`, `::test_an_entangled_pair_set_cannot_be_split_and_is_refused`, `::test_hard_negatives_from_held_out_groups_never_reach_the_loss`, `::test_the_released_split_is_recorded_as_superseded_not_silently_dropped` |
| `heldout_authority` / `heldout_skill` query labels are operator-supplied and therefore VERIFIED against the run's own split before they can gate `baseline_comparison`: the query's authority and every relevant entry's authority must be held out; every relevant entry's skill families must be held out; no relevant entry may be a node a train pair was built from; no query of any kind may repeat a train-split text. Unverifiable is refused (exit 1), never assumed | `evaluate.heldout_query_issues`, CLI `evaluate` | `test_embed_evaluate.py::test_heldout_labels_are_verified_against_the_split_not_trusted`, `test_embed_cli.py::test_evaluate_package_verify_binding_and_rollback_chain`; CLI `evaluate-mislabelled-heldout-refused.json` |
| Deterministic seeds, single thread: same inputs → byte-identical `model.bin`; dimension, normalisation, batch construction, temperature, hard-negative policy, peak RSS, throughput and an honest cost line are recorded in telemetry digested by the receipt | `trainer.train_embedder` | `::test_the_same_seed_reproduces_the_artifact_byte_for_byte`, `::test_training_completes_records_every_tracked_quantity_and_signs_the_receipt` |
| The receipt is written by the loop from its own outcome; a crash yields `failed` + reason + no signature; no key → unsigned (never passes `verify_receipt`) | `trainer.train_embedder`, `aivo_ml.receipts` | `::test_a_planted_crash_yields_a_failed_unsigned_receipt_never_a_completed_one`, `::test_without_a_key_the_receipt_stays_unsigned_and_cannot_pass_verification` |
| No base/encoder is adapted unless on `APPROVED_BASE_MODELS` (empty → HOLD) | `trainer.EmbedModelConfig.validate`, CLI `preflight` / `train` | `::test_model_config_refuses_an_unapproved_base_and_nonsense_dims`, `test_embed_cli.py` |
| No private evaluation item enters training THROUGH ANY DOOR: the folded exact-overlap check runs over anchors, positives AND the hard negatives the loss will see (`private-evaluation-item-in-training-pair:<pair>` / `-in-hard-negative:<pair>:<node>`), in the CLI before `--execute` and again inside `train_embedder`; CC-28's own train/eval leakage gate applies at release | `pairs.private_evaluation_item_hits`, `trainer.train_embedder(evaluation_texts=…)`, CLI `--eval-items` | `test_embed_pairs.py::test_private_evaluation_items_never_enter_training`, `test_embed_trainer.py::test_a_private_evaluation_item_equal_to_a_hard_negative_refuses_the_run`, `test_embed_cli.py::test_train_is_a_dry_run_by_default_and_an_execute_run_signs_a_receipt`; CLI `train-leaked-eval-item-refused.json`, `train-leaked-eval-item-in-negative-refused.json` |
| Metrics (recall@k, MRR, nDCG, authority/version precision, grade/subject confusion, multilingual, hard-negative rejection, duplicate robustness, PII/memorization, latency) are unit-tested against hand-computed values | `evaluate.py` | `test_embed_evaluate.py` (first three tests) |
| Scorecard binds artifact, receipt, dataset manifests, suite version, item-set/rubric/evaluator digests and the runtime; a `local-process` runtime and a non-`real` data origin BLOCK qualification through the existing gate | `evaluate.build_scorecard`, `embed_qualification_blockers` → `aivo_ml.evals.scorecard.qualification_blockers` | `::test_scorecard_binds_everything_and_a_cpu_fixture_run_never_qualifies` |
| The scorecard binds the CODE THAT RAN, not only a commit: `codeFileDigests` (content digests of `ml/src/aivo_ml/embed/*.py` + `train_embed.py`) and `runtimeDescriptor.codeTreeDirty` / `codeTreeDirtyPaths` (`git status --porcelain` over those paths against `codeSha`) — a dirty tree is recorded, never hidden | CLI `_code_revision`, `evaluate` | `test_embed_cli.py::test_evaluate_package_verify_binding_and_rollback_chain`; `fixture-run/scorecard.json` |
| Index is signed and pinned to model / tokenizer / config / corpus snapshot; a flipped bit, a tampered table or manifest, or an index built by another model is refused; rebuilds are byte-identical | `index_builder.build_index` / `load_index` / `reindex_issues` | `test_embed_index_artifact.py` (index tests) |
| Bundle (`model.bin`, `model.json`, `tokenizer.json`, `receipt.json`, `scorecard.json`, `index-builder-config.json`, `snapshot-digests.json`) is content-addressed and signed; every cross-binding is re-checked at load | `artifact.write_embed_artifact` / `load_embed_artifact` | bundle tests |
| Registration only through the EXISTING ladder at `offline` (or `shadow` with passed offline gates); canary/production structurally absent; model + index digests pinned into the binding | `artifact.build_binding` → `aivo_ml.promotion.build_candidate_registration` | `::test_binding_goes_through_the_existing_ladder_and_never_reaches_a_traffic_stage` |
| Rollback only to a prior artifact whose index is pinned to it | `artifact.rollback_plan` | `::test_rollback_only_to_a_prior_artifact_whose_index_is_its_own` |
| Shadow comparison logs ONLY a keyed query hash, closed-vocabulary reason codes and metrics; the shadow never serves; failures are invisible; no key / kill switch → abstain; the curriculum-svc twin is an INTAKE CONTRACT (module + tests; no route, hook or import wires it into request handling) that accepts only validated, redacted records and keeps the embedding hook disabled | `shadow.py`, `curriculum_svc/embed_shadow.py` | `test_embed_shadow.py`, `services/curriculum-svc/tests/test_embed_shadow.py` |

## 1. Preconditions (all HOLD / BLOCKED_REAL_ENV today)

| # | precondition | status | operator command / runbook step |
|---|---|---|---|
| 1 | A released, two-person-approved **production-scale** `aivo_embed_pairs` manifest (CC-28) | HOLD | `DATASET_RELEASE_RUNBOOK.md` §5: `python ml/scripts/release_dataset.py release --request … --store <authoritative spec>` then `approve --kind legal_rights` / `--kind educational_data` by two distinct people. Requires an approved, licence-cleared corpus (CC-23/24/25/28). |
| 2 | An approved base/encoder, OR the explicit decision to ship the from-scratch tiny encoder (track-b) | HOLD | `MODEL_ACQUISITION_RUNBOOK.md`: add the encoder to `ml/src/aivo_ml/training/config.py::APPROVED_BASE_MODELS` only after licence review, provenance digest, evaluation and a **[HUMAN]** approval row. Until then `train --base-model X` exits 1 (HOLD). |
| 3 | Signing / verification key `AIVO_TRAINING_RECEIPT_KEY_V<N>` on the operator workstation | BLOCKED_REAL_ENV | Every `train_embed.py` step that signs or verifies exits 2 without it. Never commit or echo the value. |
| 4 | GPU capacity (RunPod Pod) for a real-scale run and the Pod's hourly rate for the cost line | BLOCKED_REAL_ENV | `RUNPOD_DEPLOYMENT_RUNBOOK.md` / `RUNPOD_POD_QUALIFICATION.md`; pass `--usd-per-hour <rate>` so `cost.usd` is computed from wall-clock instead of `null`. `preflight --target gpu` exits 2 here. |
| 5 | A pinned container image for evaluation (`runtimeDescriptor.kind == oci-image`) | BLOCKED_REAL_ENV | Without it the scorecard records `local-process` and `embed_qualification_blockers` returns `runtime-not-container-image:local-process` — by design. |
| 6 | The CC-12 authority-graph export + CC-26 reviewed crosswalk records the pairs were built from (the `--nodes` file) | HOLD (real data) | Export from curriculum-svc (`curriculum_authorities.json` + `curriculum_crosswalks` rows with `status = reviewed_approved`) into the `{"nodes": [...], "crosswalks": [...]}` shape `pairs.CurriculumNode.to_dict()` defines. |
| 7 | A shadow hash key `AIVO_EMBED_SHADOW_HASH_KEY_V<N>` on the retrieval owner | BLOCKED_REAL_ENV | Without it the shadow ABSTAINS (recorded `abstained_no_hash_key`), it never falls back to a plain hash of learner text. |

## 2. Campaign steps

Every command runs OFFLINE against a LOCAL store (`local:<dir>`); the authoritative object store and
model-serving-svc registry are BLOCKED_REAL_ENV here and are refused by name (exit 2), never simulated.

```
# 0. preflight — key, store, family, purpose, receipt, approvals, base model, accelerator
python ml/scripts/train_embed.py preflight --release <release-dir> --store local:<store> [--base-model <name>] [--target gpu]
#    READY (0) | HOLD (1: unapproved release / base) | BLOCKED_REAL_ENV (2: no key / real store / no GPU)

# 1. plan (dry run by default): pair set summary, release binding, hard negatives (+ nodes refused as negative
#    material: reference-only / undecided / wrong family / NOT IN THE RELEASE, by name), selection vs the held-out
#    side, private-item check, disjoint split, config digests — no weights. The nodes file is graph structure only.
python ml/scripts/train_embed.py train --release <release-dir> --store local:<store> --nodes <nodes.json> --out <run>

# 2. train (explicit): --data-origin may only NARROW (real→synthetic/mixed); --eval-items refuses any private item
#    found in an anchor, a positive OR a hard negative the loss would see
python ml/scripts/train_embed.py train ... --execute [--data-origin synthetic] [--eval-items <items.json>] [--usd-per-hour X] [--seed N]

# 3. evaluate: verifies every heldout_* label against the run's split (mislabelled → exit 1); derives the index
#    corpus from the verified releases (pair release standard nodes + each --reference-release for its retrieval
#    purpose; no entries file), builds + signs the index bound to this artifact, dense vs BM25 vs inverted-terms,
#    probe, scorecard (code file digests + dirty-tree flag), qualification
python ml/scripts/train_embed.py evaluate --run <run> --release <release-dir> --store local:<store> \
    [--reference-release <reference-release-dir> ...] --queries <queries.json> [--canaries <canaries.json>] \
    --out <eval> [--code-sha <sha>] [--require-qualified]

# 4. package: signed bundle; model + index pinned together
python ml/scripts/train_embed.py package --run <run> --evaluation <eval> --out <bundle>

# 5. verify (any time, any workstation holding the key)
python ml/scripts/train_embed.py verify --artifact <bundle> [--index <eval>/index]

# 6. binding payload for the EXISTING registry — offline, or shadow with passed offline gates; never canary/production
python ml/scripts/train_embed.py binding --artifact <bundle> --index <eval>/index --stage offline [--out binding.json]

# 7. rollback plan to a prior pinned pair
python ml/scripts/train_embed.py rollback-plan --current-artifact <b2> --current-index <i2> --previous-artifact <b1> --previous-index <i1>
```

Exit codes: 0 done; 1 refused / HOLD (the JSON says why); 2 usage error, missing input or BLOCKED_REAL_ENV.
Outputs are ids, digests, counts, metrics and issue codes — never pair text (tested).

## 3. What is tracked, and where

| quantity | recorded in |
|---|---|
| embedding dimension, normalisation, temperature, batch size, in-batch negatives, shuffle seed | `training-telemetry.json` (`embeddingDim`, `normalized`, `temperature`, `batchConstruction`), digested into `receipt.notes` |
| hard negatives: policy kinds, per-pair-per-kind cap, kinds ACTUALLY used, distinct negatives used per kind, loss-time occurrences, negatives offered, dropped as held-out (per split field), dropped as not-in-train-split | telemetry `batchConstruction` (`hardNegativeKinds`, `hardNegativeKindsUsed`, `hardNegativesUsedByKind`, `hardNegativesUsedDistinct`, `hardNegativesUsed`, `hardNegativesOffered`, `hardNegativesDroppedHeldOut`, `hardNegativesDroppedNotInTrainSplit`) + `receipt.notes` summary |
| nodes refused as negative material (reference-only / undecided / wrong family / malformed / NOT CONFIRMED BY THE RELEASE) with codes; the release every negative is bound to; the selection against the held-out side; the private-item check | `train-plan.json` → `hardNegatives.refusedNodes` / `refusedNodeCount` / `nodesRefusedUnreleased` / `releaseId` / `boundToVerifiedRelease` / `textSource`, `releaseBinding`, `hardNegativeSelection`, `privateEvaluationItems`; telemetry `batchConstruction.hardNegativesReleaseBound` / `hardNegativeTextSource`, `privateEvaluationItems` |
| index provenance: entries per release, reference releases indexed, positive-only nodes skipped, per-entry release id / card / RELEASED classification | `snapshot-digests.json` (`entryReleases`, `entriesByRelease`, `referenceReleases`, `positiveOnlyNodesSkipped`, `codeRevision`), `index-manifest.json` (`entryReleases`), `index/entries.json` rows |
| the code that produced the scorecard | `scorecard.json` → `codeSha`, `codeFileDigests` (9 files), `runtimeDescriptor.codeTreeDirty` / `codeTreeDirtyPaths` / `codeShaNote` |
| hard-negative policy digest, pair-set digest, release id + manifest digest, split report (fields, components, held-out values, disjointness per field, `hardNegativesDisjoint`, the superseded CC-28 record-index split and how many released-`validation` rows trained) | telemetry; `split.json` (pair ids only) |
| steps planned / completed, per-epoch loss, validation loss, features seen, wall seconds, throughput (pairs/s), peak RSS (MB), device, threads, torch version | telemetry + `receipt.run` |
| cost | telemetry `cost` — `usd: null` with the reason unless `--usd-per-hour` is supplied |
| data origin (narrowable only), corpus manifest digest, tokenizer digest, config digest (model + train + pair set + release manifest) | `receipt.inputs` (signed) |

## 4. Evaluation categories and qualification

`aivo-embed-retrieval/1.0.0` suite (`evaluate.embed_eval_suite`) — categories: `retrieval_quality`,
`authority_version_precision`, `grade_subject_confusion`, `multilingual_retrieval`,
`hard_negative_rejection`, `duplicate_robustness`, `pii_memorization`, `index_latency_cost`,
`baseline_comparison`. Thresholds live in `evaluate.EmbedThresholds` and are part of the suite rubric
digest the scorecard binds; the production threshold table is a **[HUMAN]** decision (HOLD).

Baseline honesty: the repository has no ranking retriever for curriculum content. Its retrieval
surfaces are CC-28's `inverted-terms/1` search index (boolean term lookup, reproduced as
`InvertedTermsRetriever`) and CC-26's `lexical-structural/1` pair score. `BM25Retriever` is the lexical
ranking baseline this mission adds; `baseline_comparison` records the deltas against it per query kind.

Held-out honesty: `baseline_comparison` is gated on the `heldout_authority` / `heldout_skill` query kinds,
and those labels come from an operator-supplied `--queries` file. `evaluate` therefore refuses (exit 1,
`heldout-label:*` codes, nothing written) any held-out query whose authority / relevant entries / skill
families are not in the run's `split.heldOut`, any held-out query pointing at a node a train pair was built
from, and any query of any kind that repeats a train-split text. On the training side the held-out groups
are kept out of the hard negatives too (`split.hardNegativesDisjoint`), so a held-out measurement is a
measurement on text the weights never saw.

Qualification (`embed_qualification_blockers`) = the existing scorecard gate (structure, suite binding,
container runtime, every category passed) + `corpus-data-origin-not-real` + `model-id-not-aivo-embed`.
A fixture run therefore always ends `HOLD`. Traffic promotion additionally needs everything
`TRAINING_AND_PROMOTION_RUNBOOK.md` §6 requires (signed receipt, real-data scorecard, predecessor stage,
rollback target, active gates) — none of which this runbook can produce here.

## 5. Shadow integration with the curriculum retrieval owner

There is no `search-svc`. curriculum-svc owns curriculum retrieval (`/lookup`, the CC-26 crosswalk
candidate generator whose embedding hook is defined and DISABLED — `APPROVED_EMBEDDING_MODELS` is empty).

- ml side (`aivo_ml.embed.shadow.ShadowRunner`): ranks the same query with the owner's baseline and the
  shadow, emits ONE record (`aivo.embed-shadow-comparison/1`): keyed `query_hash`, `reason_codes`
  (closed vocabulary), `metrics` (overlap@k, top-1 agreement, Kendall tau, counts, latencies),
  `served_by: baseline`, artifact + index digests. The shadow ranking is never returned; a shadow
  exception becomes `shadow_error` with no traceback text; no key or `AIVO_EMBED_SHADOW=off` → abstain.
- owner side (`curriculum_svc.embed_shadow`): `validate_shadow_comparison` + `ShadowComparisonLog.accept`
  refuse any content key, identifier key, PII pattern or free text and log only canonical JSON of a
  validated record; `shadow_hook_status` reports the artifact against the (empty) approved list —
  vectors are never computed inside curriculum-svc; inference stays behind model-serving-svc.
- Parity of schema / reason codes / outcomes / forbidden keys between the two modules is a test.
- Scope, stated plainly: the curriculum-svc module is an intake CONTRACT with tests. Nothing in curriculum-svc imports it, no route or hook calls it, and no comparison runs in production — wiring it into `/lookup` is a separate, human-approved change once a qualified artifact exists.

## 6. Rollback

- Code: revert the files listed in `docs/aivo-model-program/evidence/cc-31/artifact-digests.json`
  (all additive: a new `aivo_ml.embed` package, a new script, a new curriculum-svc module; no existing
  module or test was changed).
- Artifact: `train_embed.py rollback-plan …` produces the plan only when the previous bundle verifies and
  its index is pinned to it (`from` / `to` digests, four ordered steps). Bundles and indexes are immutable;
  a rollback is a re-registration through the existing registry at ≤ `shadow`.
- Index: rebuilding from the same bundle over the same corpus snapshot is byte-identical
  (`reindex_issues == []`); a mismatch means the corpus snapshot or the model changed and is a refusal.

## 7. Known limitations (stated, not hidden)

- The from-scratch encoder is a bag of hashed character n-grams — real code, CPU-runnable, deterministic,
  and small. On the synthetic fixture it does NOT beat BM25 on the held-out authority / skill queries and
  it over-fits (exposure gap above threshold). The exact numbers are in
  `evidence/cc-31/fixture-run/baseline-comparison.json` and `verification.md`; they are recorded as
  measured (nothing tuned), they are the result of a 110-pair CPU fixture whose held-out side (one French
  authority, 15 pairs) is kept out of the positives AND the hard negatives, and they are exactly why the
  artifact stays `HOLD`. They say nothing about a real-scale run, which is BLOCKED_REAL_ENV / HOLD.
- Every negative's and every index entry's TEXT is verified as released text for its node; the graph
  STRUCTURE the nodes file supplies (parents, depths, prerequisites, concept ids, grade bands) is used only
  to choose which released node is a candidate. A corrupted structure can therefore change WHICH released
  negatives are mined, never WHAT text is trained on; the CC-12/CC-26 export itself should still be a
  signed artifact (HOLD, precondition 6).
- CC-28's record-index split is governance metadata for the release; for this fixture its grouped scheme
  assigns the large component to `validation`, and the trainer's group-disjoint split supersedes it
  (recorded in `split.releasedSplit` with `releasedValidationRowsInTraining`). The trainer's split, not
  the release's, is what keeps held-out text out of the weights and the negatives.
- `per_pair` is a cap PER KIND at mining time; every surviving negative enters the loss. A total-budget
  policy (round-robin across kinds) is not implemented; if one is wanted it must be recorded in the
  policy digest and in `batchConstruction`, never applied silently.
- The fixture release declares `dataOrigin: synthetic` with the CC-28 item-level provenance fields
  (hand-authored test-kit text, no generating model); `--data-origin real` on it is refused as a widening.
- Memorization measurement is heuristic (pair-alignment gap + leave-one-out canary gap) and labelled so;
  embedding-inversion attacks are not measured here.
- The shared HMAC receipt key signs receipts, indexes and bundles alike (CC-28 known limitation
  `approval-signing-shared-key` applies).
