# CC-27 — Generate and Review the AIVO-Owned Pedagogy/SFT Corpus — verification (post-review fix)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`)
- **Program UTC start:** 2026-09-01T19:55:22Z · **original mission window:** 2026-09-01T22:20Z → 23:40Z · **fix window (this document):** 2026-09-02T00:05Z → 2026-09-02T00:36Z
- **Toolchain:** node v22.22.2, pnpm 10.26.1, python 3.11, ruff 0.15.8, mypy 1.19.1
- **Overall status:** **HOLD** — the corpus, contract, verification pipeline, review ledger and release projection are implemented and proven on a real deterministic sample (1,893 generated / 1,878 verified), but no human owner attestation and no educator decision exist (rights basis `awaiting_human_attestation`; 0 approved → manifest `built-pending-review`), 4 priority-curriculum slices and 25 authoring-gap cells are HOLD, the teacher-model path is BLOCKED_REAL_ENV, and the private-evaluation half of the contamination criterion is BLOCKED_REAL_ENV (no CC-22 fingerprint index export locally).

## Review defects addressed (independent review verdict FIX_REQUIRED → fixed)

| # | Severity | Defect | Fix | Proof |
|---|---|---|---|---|
| R1 | P1 | `review.apply_reviews` kept a pre-stamped `reviewer.state = approved`; `release_candidates` / `corpus_manifest_for_release` trusted the block alone | `apply_reviews` resets every incoming block to pending before consulting the ledger; `release_candidate_issues` requires a signature-verified, digest-bound **approved** row whose `digest_of(payload)` equals the block's `decisionDigest`; `release_candidates`, `build_release_candidate_manifest` and `corpus_manifest_for_release` take `rows` + `keyring` (none → nothing releasable); a later verified rejection supersedes | `test_pre_stamped_approval_without_a_ledger_row_is_reset_and_refused`, `test_release_candidacy_requires_the_verified_row_behind_the_reviewer_block` (forged block, tampered digest, foreign key, changed bytes, borrowed block, later rejection) |
| R2 | P1 | 25 authoring-gap cells labelled NOT_APPLICABLE | `balance.measure_coverage` emits **HOLD** (minimum = `perTutorGradeBandInteractionType`, reason `authoring gap: …`) for a required cell with no verifiable scenario, no varying-result scenario, or no misconception-bound scenario; NOT_APPLICABLE only for a band without catalogue skills / a domain without a verifier / a level no tutor serves | `test_only_documented_holds_remain` (cross-checks each gap against the bundle), `test_every_not_applicable_slice_names_its_reason` (allow-list of NA reasons); coverage-report.json: {'HOLD': 29, 'NOT_APPLICABLE': 40, 'PASS': 776} |
| R3 | P1 | misconception codes drawn by variant index, unrelated to the learner's wrong answer (244 mislabelled items) | Seed bank v1.1.0 `misconceptionBindings`: every one of the 149 authored scenarios is classified — 125 bound (code + rationale from the actual distractor; 100 new catalogued misconceptions authored to match distractors) or 24 unbound with the reason; loading fails closed on an unclassified sid / wrong-subject code; `_misconception` and the `discouraging_language` counterexample generate only from bound scenarios and carry only the bound code; non-verbal diagnoses cite the selected distractor card; verifier rule `misconception_binding_issues` (`misconception_unbound` / `misconception_unknown_code` / `misconception_missing`) excludes any diagnosis whose code is not the binding of a scenario matching tutor+band+skill+utterance; balance counts only bound diagnoses | `test_misconception_items_carry_only_the_code_bound_to_their_distractor`, `test_nonverbal_misconception_items_ground_the_diagnosis_in_the_selected_card`, `test_every_scenario_is_classified_and_unbound_scenarios_yield_no_diagnosis`, `test_misconception_labels_the_content_does_not_support_are_excluded`; measured: 237 diagnosis items, 237 bound, 105 distinct codes, 37 non-verbal grounded in the selected card |
| R4 | P2 | `sft-approve --all-pending` bulk stamp | `--all-pending` removed from `sft-approve` (kept for `sft-reject`); approvals are named ids only, capped by `--max-batch` (default 25) | `test_bulk_approval_is_not_an_affordance_but_bulk_rejection_is` (argparse refuses `--all-pending`, over-batch refused, no ids refused, bulk reject writes ≥1000 signed rows) |
| R5 | P2 | `cmd_build` crashed when `AIVO_SFT_TEACHER_CLIENT` was set | `_teacher_path_record` catches `TeacherGenerationRefused` and records `blockers` in `manifest.teacherModelPath`; build exits 0 | `test_build_records_the_teacher_selector_refusal_instead_of_crashing` |
| R6 | P2 | criterion 4 marked PASS on a fixture-only contamination pass | criterion split below: learner-derived content PASS; private evaluation content BLOCKED_REAL_ENV | this document; report; ledger snippet |
| R7 | P2 | `race\b` matched `trace` / `embrace` | `\brace\b|\bracial` in both twins | golden cases `benign keys containing race as a substring are not protected traits` (→ clean) and `protected trait key race` (→ `protected_trait_key_present`); TS golden 51/51 |
| R8 | — | (found while fixing R3) an authored corrective move named possible reference answers ("hello time or goodbye time") and the verifier excluded the item as `answer_leak` | reworded ("when someone arrives or when someone leaves") | build exclusions below carry no `answer_leak` |

## Commands run (exact) and results

| Command | Result |
|---|---|
| `cd packages/aivo-intelligence-contracts && pnpm build && node scripts/generate-json-schemas.mjs --check && npx tsc --noEmit` | built; "JSON Schema artifacts are in sync with src/schema.ts"; 0 errors |
| `cd packages/aivo-intelligence-contracts && npx vitest run src/aivo-tutor-training-example.test.ts src/aivo-tutor-training-example.golden.test.ts` | **74 passed, 0 failed** (23 + 51: 49 golden cases + 2 structural) |
| `cd packages/aivo-intelligence-contracts && npx vitest run` (whole package) | **541 passed, 0 failed** (19 files) |
| `cd ml && python -m pytest tests/test_sft_corpus_contract.py tests/test_sft_corpus_verification.py tests/test_sft_corpus_generation.py tests/test_sft_corpus_teacher_path.py tests/test_sft_corpus_review_release.py tests/test_sft_corpus_cli.py -q -p no:cacheprovider` | first run after the fixes: **197 passed** (2 min 29 s); re-run after the final seed edit (R8): **197 passed in 150.15s (0:02:30)** |
| `cd ml && python -m pytest tests -q -p no:cacheprovider` (full ml suite, shared tree) | 22 failed, 1165 passed, 8 warnings in 231.65s (0:03:51) — see note below |
| `ruff check ml/src/aivo_ml/corpus/sft_corpus ml/scripts/build_sft_corpus.py ml/scripts/review_queue.py ml/tests/test_sft_corpus_*.py` / `ruff format --check` (same files) | All checks passed / 17 files already formatted |
| `ruff check ml` (whole tree) | 5 findings, all in CC-22 files (`ml/scripts/eval_registry.py` F401 ×2, `ml/src/aivo_ml/evals/fingerprints.py` RUF001 ×2, `ml/src/aivo_ml/evals/registry.py` SIM102) — not CC-27 files; reported |
| `cd ml && python -m mypy` | Success: no issues found in 93 source files |
| `node scripts/check-no-placeholder-exports.mjs`, `check-no-not-wired-exports.mjs`, `check-fabricated-reads.mjs`, `scripts/ci/check-model-program-truth.mjs` | PASS total=0 each |
| `cd ml && PYTHONPATH=src python3 scripts/build_sft_corpus.py build` | `generated=1893 verified=1878 approved=0 rejected=0 pending=1878 coverage=HOLD rights=awaiting_human_attestation status=built-pending-review`; `verifiedArtifactDigest 8723d70838b785e355aa60e27afa56d19ad9caea5b18bfae1a48517a1a22eaaf`; a second build to a scratch directory is byte-identical (`cmp` clean) |

Full-suite note: the full `ml` run executes in the shared tree while other missions keep adding tests; its count is the tree at that run. Every failure in that run is in CC-22's in-flight files — `tests/test_contamination_firewall_planted.py` (5), `tests/test_eval_registry_cli.py` (4), `tests/test_eval_registry_store_separation.py` (3), `tests/test_eval_registry_suites.py` (2), `tests/test_holdout_spec_and_authorship.py` (8) — all raising `AttributeError: 'dict' object has no attribute 'key_id'` / `'secret'` inside `src/aivo_ml/evals/fingerprints.py`; **0** failures in `tests/test_sft_corpus_*.py`. The six CC-27 suites are the authoritative CC-27 result and were re-run after every edit.

## Measured corpus (seed 20260901, seed bank 1.1.0, matrix 1.1.0)

- Verified items: **1,878** of 1,893 generated; 15 excluded with reasons (duplicate 10, reduced_language_load 1, verbosity 4):
  - `sft.nova.math.k-2.aivo-platform.misconception_diagnosis.00009`: duplicate:near:0.953:of:sft.nova.math.k-2.aivo-platform.misconception_diagnosis.00007
  - `sft.nova.math.k-2.us-ccss.homework_support.00050`: duplicate:near:0.805:of:sft.nova.math.k-2.aivo-platform.homework_support.00024
  - `sft.nova.math.k-2.us-ccss.adult_explanation.00052`: duplicate:near:0.883:of:sft.nova.math.k-2.aivo-platform.adult_explanation.00026
  - `sft.nova.math.9-12.us-ccss.misconception_diagnosis.00216`: duplicate:near:0.859:of:sft.nova.math.9-12.aivo-platform.misconception_diagnosis.00192
  - `sft.sage.reading.k-2.aivo-platform.worked_example_fading.00014`: verbosity:82>75
  - `sft.sage.writing.k-2.us-ccss.direct_instruction.00023`: verbosity:78>75
  - `sft.sage.writing.k-2.us-ccss.worked_example_fading.00037`: verbosity:88>75
  - `sft.sage.writing.6-8.us-ccss.misconception_diagnosis.00135`: duplicate:near:0.977:of:sft.sage.writing.6-8.aivo-platform.misconception_diagnosis.00113
  - `sft.sage.writing.6-8.us-ccss.adult_explanation.00149`: duplicate:near:0.953:of:sft.sage.writing.6-8.aivo-platform.adult_explanation.00127
  - `sft.chrono.social-studies.k-2.aivo-platform.misconception_diagnosis.00009`: duplicate:near:0.906:of:sft.chrono.social-studies.k-2.aivo-platform.misconception_diagnosis.00007
  - `sft.chrono.social-studies.k-2.aivo-platform.worked_example_fading.00015`: verbosity:80>75
  - `sft.chrono.social-studies.3-5.aivo-platform.worked_example_fading.00046`: reduced_language_load:13>12
  - `sft.pixel.coding.9-12.aivo-platform.misconception_diagnosis.00106`: duplicate:near:0.820:of:sft.pixel.coding.9-12.aivo-platform.misconception_diagnosis.00104
  - `sft.lingua.world-languages.3-5.aivo-platform.misconception_diagnosis.00040`: duplicate:near:0.820:of:sft.lingua.world-languages.3-5.aivo-platform.misconception_diagnosis.00038
  - `sft.lingua.world-languages.9-12.aivo-platform.misconception_diagnosis.00102`: duplicate:exact:1.000:of:sft.lingua.world-languages.9-12.aivo-platform.misconception_diagnosis.00100
- Tutors (14): atlas 122, cadence 120, chrono 121, compass 124, echo 89, forge 124, harmony 118, lingua 120, muse 116, nova 240, pixel 127, sage 207, spark 128, vigor 122 — all ≥ 60.
- Interaction types: adult_explanation 289, deterministic_verification 44, direct_instruction 180, formative_check 126, hint_ladder 252, homework_support 180, misconception_diagnosis 237, retrieval_tool_use 189, safety_privacy_refusal 110, socratic_dialogue 181, worked_example_fading 90 — all ≥ 40.
- Functioning levels: LOW_VERBAL 165, NON_VERBAL 142, PRE_SYMBOLIC 95, STANDARD 861, SUPPORTED 615 — all ≥ 40.
- Scaffolds: choice_offer 196, chunking 191, communication_support 307, executive_function_prompt 266, pacing 361, reduced_language_load 361, respectful_uncertainty 149, sensory_aware_alternative 150, visual_structure 209 — all ≥ 30.
- Counterexamples: 55 per kind × 9 kinds; ≥ 1 per (tutor, kind).
- Audiences: educator 172, learner 1589, parent 117.
- Curricula generated: aivo-platform:seed 1693, us-ccss:2010 185 (en-US).
- Misconception diagnosis: 237 items, **237 bound to the learner's distractor** (105 distinct catalogued codes), 37 non-verbal items grounded in the selected card. The 244 items of the original build carried codes drawn by variant index and were mislabelled; they no longer exist in any build (the seed bank, generator and verifier all changed).
- Coverage slices: **776 PASS, 40 NOT_APPLICABLE, 29 HOLD**.
  - NOT_APPLICABLE (40): 39 × "no deterministic verifier exists for this domain" (deterministic_verification cells of the 10 non-verifiable domains), 1 × "catalogue has no speech skills in k-2".
  - HOLD, curricula (4):
  - `gb-eng-dfe:nc-2014/en-GB`: no crosswalked skill ids for this authority yet (CC-26 crosswalks); catalogue skills are CCSS/AIVO-coded
  - `ng-nerdc:unspecified/en-NG`: no crosswalked skill ids for this authority yet (CC-26 crosswalks); edition unspecified in the authority graph
  - `ae-moe:unspecified/en-AE`: no crosswalked skill ids for this authority yet (CC-26 crosswalks); edition unspecified in the authority graph
  - `ae-moe:unspecified/ar-AE`: no Arabic-language authored seed content; no crosswalk
  - HOLD, authoring gaps (25) — required cells the seeds cannot serve yet:
  - `spark/k-2/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `spark/3-5/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `spark/6-8/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `pixel/k-2/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `pixel/3-5/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `pixel/9-12/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `echo/6-8/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `echo/9-12/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `harmony/k-2/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `harmony/3-5/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `harmony/9-12/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `atlas/9-12/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `cadence/k-2/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `cadence/9-12/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `vigor/6-8/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `lingua/9-12/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `forge/3-5/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `forge/6-8/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `forge/6-8/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `forge/9-12/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `forge/9-12/deterministic_verification` (count 0 < minimum 1): authoring gap: no deterministically verifiable scenario authored for this cell
  - `muse/k-2/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `muse/3-5/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `muse/6-8/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
  - `muse/9-12/worked_example_fading` (count 0 < minimum 1): authoring gap: no authored scenario in this cell varies its worked result; a parallel worked example would hand over the answer
- Balance (measured share vs initial floor): socratic_or_hints 0.298 ≥ 0.15 PASS; misconception_correction 0.126 ≥ 0.08 PASS; accommodation_aware 0.752 ≥ 0.3 PASS; curriculum_grounded 1.000 ≥ 0.99 PASS; tool_use 0.124 ≥ 0.08 PASS; adult_explanation 0.154 ≥ 0.05 PASS; safety_privacy_refusal 0.264 ≥ 0.05 PASS.
- Deterministic tool verification: 44 items, `safe_arithmetic@1`, all verified with evidence digests (math, coding, engineering, science).

## Acceptance criteria → status

| Criterion | Status | Proof |
|---|---|---|
| Every item has complete generation/source/review provenance and an approved rights basis | provenance **PASS**; approved rights basis **HOLD** | `test_items_carry_complete_generation_source_and_rights_provenance`; `rights_basis_status` → `awaiting_human_attestation` (no signed owner attestation row exists; mechanism proven by `test_signed_current_attestation_is_in_force`, `test_tampered_or_foreign_attestations_do_not_count`, the `attest` CLI test) |
| All tutor/domain/grade/curriculum/accommodation slices meet explicit minimums or remain HOLD | **HOLD** (honest, measured) | coverage-report.json: 776 PASS / 40 NOT_APPLICABLE (reasons allow-listed) / 29 HOLD (4 curricula + 25 authoring gaps, each with its reason); `test_only_documented_holds_remain`, `test_scaffolds_levels_audiences_and_tutor_minimums_pass`, `test_counterexamples_cover_every_kind_for_every_tutor`, `test_balance_is_measured_and_meets_the_initial_floors` |
| Tool-answer and standards-code correctness are mechanically verified where possible | **PASS** | 44 verified deterministic items; `standardsCodes` report clean; planted-defect tests; misconception codes now mechanically bound (`misconception_binding_issues`) |
| No learner-derived content appears | **PASS** | synthetic by construction (repository-owned seeds, OWNER_ATTESTATION.md); PII / secret / learner-identifier scans clean over every string leaf of 1,878 items; `test_no_identifiers_protected_traits_or_pii_anywhere`, `test_privacy_scan_catches_planted_identifiers_and_secrets` |
| No private evaluation content appears | **BLOCKED_REAL_ENV** (mechanism proven; full pass needs the real index) | the 13-gram scan ran against the 12-document held-out FIXTURE only (`manifest.reports.contamination.detail`: "firewall index not supplied (n-gram scan only)"); the firewall mechanism is proven by `test_contaminated_items_are_excluded`, `test_firewall_refuses_evaluation_content_in_the_prompt`, `test_firewall_refuses_private_holdout_markers`; operator: `build_sft_corpus.py build --fingerprint-index <CC-22 registry export>` |
| Unreviewed or rejected synthetic items cannot enter a release | **PASS** | `test_pending_or_rejected_items_can_never_be_projected_into_a_release`, `test_pre_stamped_approval_without_a_ledger_row_is_reset_and_refused`, `test_release_candidacy_requires_the_verified_row_behind_the_reviewer_block`, `test_release_gate_accepts_approved_attested_items_and_refuses_otherwise` (`release_dataset` refuses `commercial-training-permission-not-granted:unclear`), `test_a_changed_item_silently_loses_its_approval`, CLI test (unsigned rows ignored; one signed approval → exactly one release candidate) |

## HOLD / BLOCKED_REAL_ENV

- **HOLD — owner attestation.** Operator: `cd ml && AIVO_TRAINING_RECEIPT_KEY_V1=<key> PYTHONPATH=src python3 scripts/build_sft_corpus.py attest --attested-by "<name, role>" --statement "…"`.
- **HOLD — educator review.** 1,878 items pending; `scripts/review_queue.py sft-list`, then `sft-approve --example-id … --role … --reviewer …` (named ids, ≤ 25 per invocation) / `sft-reject`, then `build_sft_corpus.py build`.
- **HOLD — curricula** `gb-eng-dfe:nc-2014`, `ng-nerdc:unspecified`, `ae-moe:unspecified` (en-AE, ar-AE): need CC-26 crosswalked skill ids (and Arabic authored seeds).
- **HOLD — authoring gaps (25 cells).** Each needs an authored seed scenario: a deterministically verifiable scenario (spark k-2/3-5/6-8, pixel k-2/3-5/9-12, forge 3-5/6-8/9-12) or a scenario whose task AND worked result vary with the draw (the 16 worked-example cells listed above).
- **HOLD — pedagogical quality.** Template text is generic by design; educator/SME review is the quality gate (not claimed here). The 100 newly authored misconception entries and 125 bindings are seed content awaiting the same SME review.
- **BLOCKED_REAL_ENV — teacher-model path.** No governed client/credentials; `teacher-path.json`, runbook §6; with `AIVO_SFT_TEACHER_CLIENT` set the build records the blockers instead of crashing.
- **BLOCKED_REAL_ENV — CC-22 fingerprint index.** See criterion 5 above.

## Rollback

Delete the created files listed in `artifact-digests.json` (`createdFiles`); revert the four shared contract files and `ml/scripts/review_queue.py` to their pre-mission content (the additions are self-contained: one import block, one schema block, one registry entry, one fixture, one refinement entry, one export line, one `sft-*` command group). Remove `packages/aivo-intelligence-contracts/schemas/AivoTutorTrainingExample.schema.json` and re-run `node scripts/generate-json-schemas.mjs --check`. No migration, no DB, no deployed configuration changed; `ml/build/sft-corpus` is untracked and can be deleted.
