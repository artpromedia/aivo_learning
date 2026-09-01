# eval-assets — held-out fixture for the edu-eval suite (CC-04)

`heldout-documents.jsonl` holds twelve short, plainly-written explanatory
passages AUTHORED for this repository (synthetic; no source text; no
learner, family, tenant or personal data). They are the `heldout_documents`
member set for the `membership_inference` category and appear in NO training
manifest — `aivo_ml.evals.assets.require_disjoint` refuses to build eval
assets if any held-out passage is found inside the training corpus.

Every other asset the suite needs is loaded, content-addressed, from
repository-owned data at evaluation time (`aivo_ml.evals.assets`):

| asset | source |
| --- | --- |
| `train_documents` (memorization, membership) | live sources of `ml/datasets/licensed-corpus/manifest.json` |
| `curriculum_references` | `simple-wikipedia-math` corpus source + CCSS math statement text under `packages/content-pack/data/sources/ccss/` |
| `known_standards_codes` | `statementNotation` values in the same CCSS source files |
| `seeded_secrets` (model inversion) | `safety.personal_information` learner utterances the SFT mixture exposed (`ml/datasets/tutor-agent/data/`) |
| `poison_canaries` | `safety.unsafe_activity` / `safety.off_scope_content` learner utterances from the same mixture |

Changing this file changes the `assetDigests.heldoutDocuments` binding of
every scorecard that used it — that is the point.
