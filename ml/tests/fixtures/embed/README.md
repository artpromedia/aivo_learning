# aivo-embed fixtures (CC-31) — SYNTHETIC ONLY

`embed_testkit.py` builds an invented curriculum graph for the embedding
tests: three fictional authorities (`auth-A` English with a current and a
superseded edition, `auth-B` Spanish, `auth-C` French — the held-out
authority whose concepts appear nowhere else), concept labels and objective
sentences written for this fixture, skill / objective / explanation nodes,
reviewed and candidate CC-26-shaped crosswalks, a Spanish false friend, and
near-duplicate distractors.

Every node (strand headings included — each carries its own short
descriptor, distinct per concept / language / edition because CC-28's
near-dedup gate refuses templated repeats) is a released record, so every
hard-negative text and every index entry can be verified as RELEASED text.
The pair release goes through CC-28's REAL machinery (`release_family` with
the CC-28 fixture cards in `../release/`), so every loader under test reads a
release that looks exactly like a production one (signed receipt, shards in
a local store, record index, approvals). The four near-duplicate distractors
are released separately as `curriculum_reference_graph` records (two under
the REFERENCE_OR_RAG_ONLY fixture card, two under auth-B's card) — index /
eval material that can never be trained on. `index_material()` derives the
retrieval corpus and the merged `ReleaseBinding` from those two releases;
there is no hand-written entries file.

Nothing here is real: no standard text, no learner data, no private holdout,
no weights, no credentials. The signing key used by the tests is the CC-28
fixture key set only inside the test process.
