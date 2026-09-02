# CC-25 — Deterministically Extract, Normalize, and Exclude Third-Party Content — verification (review-fix pass)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`; the working
  tree also carries other missions' commits and uncommitted edits — none in this mission's write set)
- **Program UTC start:** 2026-09-01T19:55:22Z · **mission window:** 2026-09-01T22:32:42Z → 2026-09-01T23:52:27Z ·
  **review-fix pass:** 2026-09-02T00:08:00Z → 2026-09-02T00:24:00Z (this bundle supersedes the first one)
- **Toolchain:** python 3.11, pypdf 6.16.2 (importable here via the shared image, NOT pinned by `ml/` — see
  "CI dependency path"), ruff 0.15.8, mypy 1.19.1, pytest. No GPU, no object store, no production signing key.
- **Overall status:** **PASS** for everything provable in the repository (deterministic parsers, versioned
  schemas, reversible boilerplate removal, item-level exclusions incl. text-level answer keys / solutions /
  marking schemes / late teacher-only markers, rights-preserving channel routing with NO graph nodes for
  HOLD / REJECTED / EVALUATION_ONLY sources, exact asset-reference matching, exact dropped-answer locators,
  content-addressed derived versions with reproducible diffs, signed run receipts, 129 tests, full `ml`
  suite 1167 passed / 0 failed / 0 skipped); **HOLD** for real-snapshot normalization (no approved raw zone),
  CC-28 consumption and OCR (hook only); **BLOCKED_REAL_ENV** for the production signing key and the
  derived-zone object store.

## Review defects and how each was closed

| # | Reviewer defect | Fix (all inside the mission's write set) | Proof |
|---|---|---|---|
| P1-1 | Answer keys, solutions, marking schemes and late `Teacher only:` markers reached `training/units.jsonl` on trivial variants (`ASSESSMENT_RE` on headings only, `TEACHER_ONLY_RE` on `text[:200]`, `ANSWER_LINE_RE` only inside `_emit_exercise`) | `exclusions.py` 1.1.0: `answer_marker_in_text()` (leading `Answers:` / `Answer key …:` / `Solutions …:` / `Marking scheme:` / `Mark scheme …:` / `Scoring guide:` / `Correct answer:` / `Model answer:` block with the colon within 80 chars; explicit `Answer:`/`Solution:` at a line or sentence start anywhere; text opening with "The answer is …") applied to the unit TEXT in `text_findings` (vocabulary units exempt); `TEACHER_ONLY_RE` over the whole text; `split_answer_key` also splits the sentence form "The answer is …" at a sentence start (worked examples `Example N:` keep their explanation, still lose an explicit `Answer:`); an all-answer block (`1. The answer is five.`) is quarantined whole (`_emit_exercise` → `_emit_section` with an extra finding). Fixture `fractions-lesson.html` gained `Q3. … The answer is one quarter …`, `Answers: …`, `Solutions to the practice questions: …`, `Marking scheme: …` under **Practice** and a 238-char paragraph with a late `Teacher only:` under **Lesson flow**; goldens/cards regenerated. | `test_answer_keys_are_detected_in_the_text_not_only_in_headings` (10 shapes), `test_answer_words_in_ordinary_prose_are_not_answer_keys`, `test_vocabulary_terms_named_solution_or_answer_are_definitions_not_answer_keys`, `test_teacher_only_markers_are_found_anywhere_in_the_text`, `test_answer_key_split`; e2e `test_mixed_licence_document_is_split_and_third_party_material_quarantined` (12 forbidden strings, 9 quarantined text units with reasons) and the reviewer's exact shapes in `test_answer_keys_solutions_marking_schemes_and_late_teacher_markers_never_reach_training`; `sample-run/ledgers/exclusions.jsonl` |
| P1-2 | `REFERENCE_GRAPH_ADMITTED = SOURCE_CARD_CLASSIFICATIONS` wrote HOLD/REJECTED objective text into `reference/graph/nodes.jsonl` (a rights widening vs CC-11 download blockers) | `REFERENCE_GRAPH_ADMITTED = (TRAINING_CANDIDATE, REFERENCE_OR_RAG_ONLY, KT_POLICY_RESEARCH_CANDIDATE)` — EVALUATION_ONLY excluded too (its standards belong to the evaluation registry, CC-22); new exclusion kind `licence_decision_forbids_reference_graph` (`EXCLUSION_KINDS`, ExclusionRecord schema regenerated, schema 1.1.0); a second serialization guard refuses a run that would write a non-admitted standard as a node; runbook §4 rows now "no / no / no" | `test_non_training_classifications_never_reach_training_shards` (nodes == 0 and the objective text absent from every non-quarantine file for EVALUATION_ONLY / HOLD_RIGHTS_UNCLEAR / REJECTED; nodes == 2 for REFERENCE_OR_RAG_ONLY / KT), `test_route_channels_table`, `test_planted_defect_graph_routing_bug_cannot_write_a_graph_node`; sample run unchanged in node count (12: the only REJECTED card is an asset card) |
| P1-3 | Module-level `pytest.importorskip("pypdf")` silently skipped 63/108 tests when pypdf is absent, and the requested pin targeted `ml/requirements.txt` (not installed by CI; PyTorch-only index) | No module-level skip anywhere. `test_normalize_cli.py` needs no PDF (skip removed). `test_normalize_parsers.py`: only the 4 PDF-specific cases skip, per test, with the reason naming the pin. `test_normalize_pipeline.py`: the `e2e` fixture **fails** (`pytest.fail`, never skips) without pypdf because the acceptance fixture set includes a PDF. Orchestrator action corrected to `pypdf==6.16.2` in **`ml/requirements-dev.txt`** (the file `reusable-python-validate.yml` installs for `service: ml`; no custom index) | JUnit of the full run: 129 normalize cases, 0 skipped; docstring of `test_normalize_pipeline.py`, runbook "Test dependency", this section |
| P2-4 | `_same_reference` suffix matching (`/img/a.jpg` == `…/other/img/a.jpg`) could locate an ineligible descendant on the wrong asset | `same_reference()` is exact equality of `safe_reference()` forms after resolving a relative reference against the document's own URL (`retrievalEvidence.finalUrl` / `sourceUrl`, threaded through `_Context.base_url` to `asset_matches_card` and `scope_matches_asset`); an unresolvable relative reference matches nothing absolute (descendant stays unlocatable → training blocked) | `test_reference_matching_is_exact_never_a_suffix`, `test_descendant_card_is_located_only_on_the_exactly_matching_asset`, `test_descendant_card_on_a_suffix_only_match_stays_unlocatable_and_blocks_training`; runbook §6 |
| P2-5 | Dropped-answer locator collapsed to the whole block when the block text had surrounding whitespace | `split_answer_key` returns the match offset; `_emit_exercise` records `charStart = block.charStart + leading-whitespace + offset`, `charEnd = charStart + len(answer)` | e2e slices the before-text at every dropped-answer locator and gets exactly `Answer: Either of the two equal parts …` and `The answer is one quarter, because …`; the synthetic-HTML test does the same for `The answer is five pens …` |

Versions bumped because behaviour/shape changed: `PIPELINE_VERSION` 1.0.0 → 1.1.0, `NORMALIZATION_SCHEMA_VERSION`
1.0.0 → 1.1.0 (13 generated schemas regenerated, drift `[]`), exclusions detector 1.0.0 → 1.1.0 — so the same
inputs mint a NEW derived version (`dv-d103ccfd20731b62006784b3a7b17fcb` in the regenerated sample run).

## CI dependency path (for the certifier)

`.github/workflows/ci.yml` → job `ml-validate` → `reusable-python-validate.yml` with `service: ml`,
`source-path: ml`, no `extra-requirements`. Its pytest step installs `pytest` and `ml/requirements-dev.txt`
only, then runs `cd ml && python -m pytest -q`. `pypdf` is not in `ml/requirements-dev.txt` today (it is
importable in this workspace only because `services/ai-svc/requirements.txt` pulled it into the shared image).
Until the orchestrator adds `pypdf==6.16.2` there: 4 PDF parser unit tests skip visibly with a reason, and
the 20 end-to-end acceptance tests in `test_normalize_pipeline.py` that use the `e2e` fixture FAIL loudly
(never skip). `ml/requirements.txt` is the wrong file: CI never installs it and its file-global
`--index-url https://download.pytorch.org/whl/cpu` does not host pypdf.

## Commands run (exact) and results — final bytes

| Command | Result |
|---|---|
| `cd ml && python -m pytest tests/test_normalize_schemas.py tests/test_normalize_parsers.py tests/test_normalize_boilerplate.py tests/test_normalize_exclusions.py tests/test_normalize_language_quality.py tests/test_normalize_pipeline.py tests/test_normalize_cli.py -v` | **129 passed, 0 failed, 0 skipped** (`normalize-tests.log`; pypdf present, PDF cases ran for real) |
| `cd ml && timeout 3000 python -m pytest tests -q -p no:cacheprovider --junitxml=…` (full ml suite, shared tree) | **1167 passed, 0 failed, 0 skipped**, 8 warnings, 2 min 40 s (`ml-full-suite.log`); JUnit: 129 `test_normalize_*` cases, none skipped |
| `ruff check <31 touched Python files>` / `ruff format --check <same>` | All checks passed / 31 files already formatted |
| `ruff check ml` (whole directory) | 2 findings remain, both **outside this mission's write set**: `ml/src/aivo_ml/evals/fingerprints.py:148` (RUF001 ambiguous quotation marks, CC-22's file) — reported, not touched; an earlier run during another mission's in-flight edit showed 2 additional unused-import findings that are gone at report time |
| `cd ml && python -m mypy` (whole package per `ml/pyproject.toml`) | Success: no issues found in 93 source files |
| `python ml/tests/fixtures/normalize/build_fixtures.py --check` | fixtures in sync (cards re-bound to the new `fractions-lesson.html` bytes, goldens regenerated) |
| `python ml/scripts/normalize_snapshot.py --json schemas --check` | exit 0, drift `[]` (`cli/schemas-check.json`) |
| `normalize_snapshot.py --json run …` (fixture snapshot, test key) → `run` again → `verify` with key → `verify` without key → `diff` self → `run` without key → `run` with a wrong digest → `run` with a missing registry | exit codes **0 / 0 (reused) / 0 / 1 (unverifiable-no-keyring) / 0 (identical) / 1 (signing-unavailable, nothing on disk) / 1 (object refused, run `refused`) / 2** (`cli/exit-codes.txt`, transcripts `cli/*.json`) |
| Sample derived version over the six fixture objects (`sample-run/`) | outcome `completed`; 6 objects, 46 units, 28 training, 35 reference-text, 12 graph nodes, 10 edges, 14 quarantined (1 redacted), 21 exclusions, 24 removed spans, 1 review row (OCR), 1 OCR hook, 0 duplicates; signature verifies with the test key; 0 answer-key / teacher-only strings in `training/units.jsonl` (scanned) |
| Parser bump (text 1.0.0 → 1.1.0 upper-casing paragraphs) over the same snapshot (`parser-bump/`) | new derived version `dv-fcc55020d8bedc5b3f6ef6504779623c`; `diff.json`: `identical: false`, parser change listed, training 3 changed / 0 added / 0 removed / 25 unchanged, graph nodes 12 unchanged; the diff is reproducible |
| Leak scan over this bundle (`jane.doe`, `555-867`, AWS-key shape, test-key value, scratch paths) | no hits |

## Acceptance criteria → proof

| Criterion (verbatim) | Status | Proof |
|---|---|---|
| Every normalized record maps back to exact approved raw bytes and locator. | PASS | bytes read only when `sha256 == manifest.sha256 == card.retrievalEvidence.contentSha256` (`test_object_level_refusals_are_recorded_and_make_the_run_refused`); every envelope carries `rawObjectSha256`, `rawObjectKey`, `locator{page,itemPath,charStart,charEnd}`, `normalization.beforeSha256`; `test_every_record_maps_back_to_exact_raw_bytes_and_locator` re-parses raw bytes, slices at the locator, deletes the recorded spans and reproduces every unit text; dropped-answer exclusions now name the exact span (P2-5); `test_reversible_provenance_before_and_after_hashes_reconstruct` |
| Rights/exclusion decisions survive to item level. | PASS | the card chain's decision is restated on every unit, never widened (`test_training_channel_only_ever_carries_decided_training_candidates`); item-level exclusions with kind + reason + locator + masked excerpt for third-party image (descendant located by EXACT `assetUrl` equality), NC blockquote, card-scope poem, answer keys in headings AND text (answers list, solutions, marking scheme, `Answer:`/`The answer is …` parts of exercises), teacher-only anywhere in the text, PII (unit redacted), trademark, logo (`test_mixed_licence_document_…`, `test_answer_keys_solutions_marking_schemes_and_late_teacher_markers_never_reach_training`); `excludedSourceIds` = the located ineligible descendant; unlocatable / suffix-only descendant or unparseable scope withhold the whole object from training |
| Parser changes produce new derived versions and reproducible diffs. | PASS | derived-version id = f(pipeline, schema, parser identities incl. pypdf version, detector versions, config, snapshot digest, ledger digest) — this very fix pass changed pipeline/schema/detector versions and minted a new id; `test_parser_change_creates_a_new_derived_version_with_a_reproducible_diff`, `test_idempotent_rerun_reuses_and_tampered_outputs_are_refused`, `test_derived_version_id_depends_on_config_and_ledger`; evidence `parser-bump/diff.json` |
| Reference-only content cannot cross into training output. | PASS | `route_channels` admits `training` only for decided, unblocked `TRAINING_CANDIDATE`; REFERENCE_OR_RAG_ONLY / KT reach the graph + reference text only; EVALUATION_ONLY / HOLD / REJECTED reach nothing (no node, no text) — `test_non_training_classifications_never_reach_training_shards`, `test_undecided_pending_and_revoked_sources_reach_nothing`, `test_route_channels_table`; two serialization guards (`test_planted_defect_routing_bug_cannot_write_a_training_shard`, `test_planted_defect_graph_routing_bug_cannot_write_a_graph_node`); graph and text outputs are separate files |
| Mixed-licence and third-party fixtures are correctly split/quarantined. | PASS | `fractions-lesson.html` (CC BY collection, CC BY-NC passage, third-party photo with a REJECTED card, guest poem under a card scope, worked example kept whole, `Q3.` with a sentence-form answer, `Answers:` / `Solutions …:` / `Marking scheme:` under a neutral **Practice** heading, answer-key section, teacher notes, a late `Teacher only:` under **Lesson flow**, PII, trademark, logo) → 14 training units (7 sections, 4 exercises with answers dropped, 2 vocabulary, 1 citation), 9 quarantined text units (one redacted) + 2 quarantined assets, exclusions of 9 kinds with locators; the reviewer's exact shapes on a second synthetic lesson; `ocr-scan.txt` → OCR-noise spans removed, low-quality paragraphs withheld; PDF image-only page → OCR hook + review queue; goldens pin page/item-level output |

## HOLD / BLOCKED_REAL_ENV

- **HOLD — no approved raw zone.** Nothing real has been normalized; CC-24 must emit the snapshot manifest of
  `NORMALIZATION_RUNBOOK.md` §1. Operator command once it exists:
  `AIVO_TRAINING_RECEIPT_KEY_V1=… python ml/scripts/normalize_snapshot.py run --snapshot-root <raw-zone> --manifest <snapshot.json> --registry <registry.json> --out <derived-zone>`.
- **HOLD — CC-28 consumption.** `release_dataset()` must read `training/units.jsonl` of a `completed` derived
  version only, carry `objects[].excludedSourceIds` into `SourceRights.excluded_source_ids`, and bind the
  run-receipt digest; graph/reference outputs feed CC-12/CC-26, never a manifest.
- **HOLD — OCR.** Interface only (`OcrHookRecord`); image-only pages wait in the review queue.
- **BLOCKED_REAL_ENV — production signing key** (`AIVO_TRAINING_RECEIPT_KEY_V<N>`); the sample run is signed with the test key.
- **BLOCKED_REAL_ENV — derived-zone object store**; runs are directories today.
- **Orchestrator action (outside this write set):** `pypdf==6.16.2` appended to `ml/requirements-dev.txt`.

## Operator actions

- CC-24: emit the snapshot manifest and pass the exported registry (`ml/scripts/source_cards.py export` / migration 0250) to `normalize_snapshot.py run`.
- Set `AIVO_TRAINING_RECEIPT_KEY_V<N>` in the normalization environment; never use `--allow-unsigned` outside dev.
- CC-28: consume `training/units.jsonl` + `run-receipt.json` of `completed` runs only; treat `outcome: refused` as no release input.
- Regenerate goldens only after a reviewed parser/boilerplate change: `python ml/tests/fixtures/normalize/build_fixtures.py`.

## Rollback

Delete `ml/src/aivo_ml/corpus/normalize/`, `ml/scripts/normalize_snapshot.py`, `ml/tests/test_normalize_*.py`,
`ml/tests/fixtures/normalize/`, `docs/aivo-model-program/NORMALIZATION_RUNBOOK.md` and this evidence directory.
No shared file, migration, workflow, package manifest or orchestrator-owned file was changed (the uncommitted
edits to `ml/src/aivo_ml/corpus/{contamination,release_gates}.py` in the tree belong to other missions and
contain no normalize references); derived versions on disk are plain directories and can be deleted
independently of raw bytes and the card registry.
