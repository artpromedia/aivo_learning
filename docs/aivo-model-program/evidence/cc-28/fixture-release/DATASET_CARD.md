# Dataset card — aivo_educore_sft/fx-aivo-educore-sft/1.0.0

- Family: `aivo_educore_sft` (manifest kind `aivo.release.aivo-educore-sft/1`)
- Purpose: training / rights purpose `model_training`
- Intended use: supervised training of aivo-educore under the training principal
- Records: 6 (sft_example)
- Storage: training store, principal `aivo-model-training-rw`, prefix `released-shards/aivo-educore-sft/fx-aivo-educore-sft/d7d7e07b01f7b3bb4e2165c14e6f05e86f26b458f9490fb277742553c200b73f/`

## Prohibited uses

- learner-, family-, tenant-, school- or district-specific weights or adapters
- generative text training from learner-interaction data (aivo-kt / aivo-policy families feed knowledge-tracing and shadow-policy research only)
- training on a reference-graph or evaluation-only release (their manifest kinds, prefixes and principals are distinct so a training loader cannot open them)
- production decisions by a learned policy (the deterministic planner remains authority)
- use outside the permitted purposes recorded on each source's rights record

## Gates

- `provenance_digests`: pass (measured 6, findings 0)
- `revocation_state`: pass (measured 4, findings 0)
- `licence_effective_dates`: pass (measured 2, findings 0)
- `pii_identifiers`: pass (measured 6, findings 0)
- `child_data_policy`: pass (measured 4, findings 0)
- `item_level_rights`: pass (measured 6, findings 0)
- `third_party_exclusion`: pass (measured 6, findings 0)
- `exact_near_dedup`: pass (measured 6, findings 0)
- `benchmark_holdout_contamination`: pass (measured 6, findings 0)
- `answer_leakage`: pass (measured 6, findings 0)
- `toxic_unsafe_content`: pass (measured 6, findings 0)
- `memorization_risk`: pass (measured 6, findings 0)
- `ocr_quality`: pass (measured 6, findings 0)
- `language_distribution`: pass (measured 6, findings 0)
- `grade_distribution`: pass (measured 6, findings 0)
- `subject_distribution`: pass (measured 6, findings 0)
- `jurisdiction_distribution`: pass (measured 6, findings 0)
- `source_dominance`: pass (measured 6, findings 0)
- `train_eval_leakage`: pass (measured 6, findings 0)

## Known limitations

- approval-signing-shared-key
- memorization-heuristic
- unsafe-content-lexicon
- ocr-quality-scorer
- fixture-scale
- slices-measured-not-capped
- contamination-scope
