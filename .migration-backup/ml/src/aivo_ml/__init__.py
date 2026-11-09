"""AIVO model-plane training pipelines (Workstream A8, GL-A8-7).

Track A (adapt a benchmarked open-weight base) and Track B (train from
scratch on a licensed corpus).

NOTHING HERE HAS TRAINED A MODEL. This package is the pipeline, exercised
on tiny CPU models and synthetic fixtures. See README.md for the full
status table and the named remainders.

Only the dependency-free surface is re-exported here: `aivo_ml.corpus`,
`aivo_ml.tokenizer` and `aivo_ml.receipts` import without torch, so the
gates that decide what may be trained do not require the ability to train.
Import `aivo_ml.training.*` directly when torch is available.
"""

__all__ = ["__version__"]

__version__ = "0.1.0"
