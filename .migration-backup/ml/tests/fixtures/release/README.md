# Release-family fixtures (CC-28) — SYNTHETIC ONLY

Eight invented training-source cards (`source-cards/`), validated against the
shared `TrainingSourceCard.schema.json`, and `release_testkit.py`, which builds
per-family requests (records, rights ledger, corpus manifest, decided card
ledger, synthetic acquisition / extraction receipt digests, evaluation items)
whose gates all PASS on the fixture. Tests plant ONE defect at a time.

Nothing here is real: hosts do not resolve, digests are derived from fixture
strings, "learners" are opaque surrogates, texts are invented lesson snippets.
No corpus, weights, secrets, learner data or private holdout answers.
