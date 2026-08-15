"""Controlled base-model acquisition (EduCore Production, Phase 3).

Python twin of the acquisition vocabulary in
``@aivo/aivo-intelligence-contracts`` (src/educore-production.ts):
provider allowlist, immutable-revision discipline, content-addressed
snapshots and honest acquisition receipts.

Everything in this package that gates an acquisition — the policy, the
cache manifest, the receipts — is stdlib-only and importable without
torch, transformers or huggingface_hub. The Hugging Face provider lazily
imports ``huggingface_hub`` only when actually asked to talk to the hub;
tests exercise the identical code paths through :class:`LocalDirProvider`
with zero network access.

CPU-proof status (honest): the policy gates, cache verification,
receipts, LocalDirProvider and the full acquire() pipeline are exercised
by tests on CPU with no network. HuggingFaceProvider's hub calls have
NOT been exercised against the live hub from this repository.
"""
from __future__ import annotations

from aivo_ml.acquisition.cache import verify_cache
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import HuggingFaceProvider, LocalDirProvider
from aivo_ml.acquisition.receipts import AcquisitionReceipt
from aivo_ml.acquisition.service import AcquisitionRefused, acquire

__all__ = [
    "AcquisitionPolicy",
    "AcquisitionReceipt",
    "AcquisitionRefused",
    "HuggingFaceProvider",
    "LocalDirProvider",
    "acquire",
    "verify_cache",
]
