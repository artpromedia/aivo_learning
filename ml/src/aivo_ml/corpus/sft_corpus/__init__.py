"""AIVO-owned pedagogy / SFT corpus (CC-27).

The primary shared tutoring-behaviour corpus is GENERATED from AIVO-owned
seeds — the skill catalogue (`packages/skill-graphs`), the authored scenario
banks (`aivo_ml.corpus.trajectory_generator`), the pedagogy seed bank and the
counterexample bank under `ml/datasets/tutor-agent/sft-seeds/` — never from
restricted textbooks or learner conversations.

Modules:

* :mod:`example_contract` — Python twin of the versioned
  ``AivoTutorTrainingExample`` contract (vocabularies, issue-list validator,
  JSON-Schema validation against the generated artifact, canonical digests).
* :mod:`seeds` — content-addressed loading of every AIVO-owned seed source
  plus the rights basis (owner attestation) each item rests on.
* :mod:`generator` — deterministic template generation over the coverage
  matrix (mode ``template``).
* :mod:`counterexamples` — adversarial pairs with the correct refusal /
  redirect behaviour.
* :mod:`teacher_provenance` — the teacher-model path: pins, terms/legal basis,
  the eval-content firewall, and a client seam that FAILS CLOSED without
  every pin (no credentials here → BLOCKED_REAL_ENV for real runs).
* :mod:`verification` — schema validation, deterministic tool verification
  (safe arithmetic / template semantics, never ``exec``), safety + privacy
  scanning (reusing the corpus scanners and release-gate identifier classes),
  dedup and contamination (CC-22's gate).
* :mod:`review` — the educator review ledger, digest-bound approvals, and the
  release-candidate manifest that only approved items may enter.
* :mod:`balance` — the coverage matrix, per-slice minimums, and MEASURED
  balance (never hard-coded permanent ratios).
"""

from __future__ import annotations

from aivo_ml.corpus.sft_corpus.example_contract import (
    AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION,
    canonical_line,
    example_digest,
    validate_example,
)

__all__ = [
    "AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION",
    "canonical_line",
    "example_digest",
    "validate_example",
]
