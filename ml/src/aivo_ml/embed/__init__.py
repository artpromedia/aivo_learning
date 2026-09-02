"""``aivo-embed`` — the curriculum-retrieval embedding model (CC-31).

A SEPARATE, independently versioned artifact: its own pair contract
(:mod:`.pairs`), deterministic hard-negative mining (:mod:`.hard_negatives`),
a contrastive trainer that runs on CPU over tiny fixtures
(:mod:`.trainer`), retrieval evaluation against a lexical baseline
(:mod:`.evaluate`), a signed, model-bound vector index
(:mod:`.index_builder`), a signed artifact bundle with a pinned
model+index rollback plan (:mod:`.artifact`) and the shadow-comparison
contract the curriculum retrieval owner consumes (:mod:`.shadow`).

Nothing here hides embedding behaviour inside EduCore, reaches a hosted
provider, or serves traffic: every artifact is registrable at ``offline``
(or ``shadow`` after passed offline gates) through the EXISTING promotion
ladder (:mod:`aivo_ml.promotion`), and the only training inputs are a
CC-28 released ``aivo_embed_pairs`` manifest plus, for retrieval-purpose
use only, a released ``curriculum_reference_graph``.
"""

from __future__ import annotations

EMBED_MODULE_VERSION = "1.0.0"
EMBED_MODEL_ID = "aivo-embed"

__all__ = ["EMBED_MODEL_ID", "EMBED_MODULE_VERSION"]
