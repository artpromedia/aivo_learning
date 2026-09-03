"""Controlled base-model acquisition (Secure Intake, Prompt 02).

The one controlled path from a candidate record to an immutable,
content-addressed, signed snapshot at ``metadata_unverified``:

  * :mod:`policy` — the fail-closed contract (closed provider allowlist,
    full-40-hex immutable revisions, safetensors-only weights, archive/
    pickle/executable refusal, path safety, quotas; ``trust_remote_code``
    is a constant False, never configurable);
  * :mod:`providers` — LocalDirProvider (tests/offline) and
    HuggingFaceProvider (isolated ``local_dir`` downloads — the shared HF
    cache is never mutated), streaming sha256 with size guards, symlink/
    special-file refusal, upstream LFS identity capture;
  * :mod:`inspection` — JSON validity/size + remote-code refusal
    (auto_map / trust_remote_code / custom_pipelines / missing model_type);
  * :mod:`cache` — the content-addressed staging area, offline byte-level
    re-verification, and the read-only freeze;
  * :mod:`sbom` — SBOM + dependency-lock record;
  * :mod:`receipts` — signed, credential-scanned acquisition receipts;
  * :mod:`approvals` — the DISTINCT, dated, attributable, signed approval
    ladder; nothing in acquisition can assign ``approved_for_adaptation``;
  * :mod:`offline_load` — network-disabled subprocess load verification
    (PASS / FAIL / BLOCKED_REAL_ENV, honestly);
  * :mod:`service` — the fail-closed ``acquire()`` orchestration.

CC-24 extends the same package with the rights-gated CORPUS downloader
(training-source cards, not base models): :mod:`plan_verification`
(signed, digest-pinned acquisition plan + the CC-11 raw-zone gate),
:mod:`url_policy` (SSRF / rebinding / redirect / size defences),
:mod:`archive_guard`, :mod:`connectors`, :mod:`landing_zone` (write-once
content-addressed raw zone), :mod:`receipts_corpus` and
:mod:`corpus_downloader` (``acquire_corpus()``).

Everything that GATES an acquisition is stdlib-only and importable
without torch, transformers or huggingface_hub; heavyweight imports are
lazy and their absence is a reported outcome, never a silent pass.
"""

from __future__ import annotations

import importlib
from typing import Any

from aivo_ml.acquisition.approvals import ApprovalRecord, ApprovalRefused, apply_approval
from aivo_ml.acquisition.cache import freeze_snapshot, verify_cache
from aivo_ml.acquisition.offline_load import verify_offline_load
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import HuggingFaceProvider, LocalDirProvider
from aivo_ml.acquisition.receipts import AcquisitionReceipt
from aivo_ml.acquisition.service import AcquisitionRefused, acquire

#: CC-24 names are resolved LAZILY (PEP 562). The corpus downloader imports
#: the source-card contract (``aivo_ml.corpus.source_cards``), which imports
#: this package's receipt signing; an eager import here would be an import
#: cycle for every module that imports the contract first (the offline
#: CLIs do). Nothing is stubbed: each name resolves to the real object on
#: first access.
_CC24_LAZY_EXPORTS: dict[str, tuple[str, str]] = {
    "AcquisitionPlan": ("aivo_ml.acquisition.plan_verification", "AcquisitionPlan"),
    "PlanRefused": ("aivo_ml.acquisition.plan_verification", "PlanRefused"),
    "load_verified_plan": ("aivo_ml.acquisition.plan_verification", "load_verified_plan"),
    "verify_plan": ("aivo_ml.acquisition.plan_verification", "verify_plan"),
    "CorpusAcquisitionReceipt": ("aivo_ml.acquisition.receipts_corpus", "CorpusAcquisitionReceipt"),
    "CorpusAcquisitionRefused": (
        "aivo_ml.acquisition.corpus_downloader",
        "CorpusAcquisitionRefused",
    ),
    "CorpusAcquisitionRun": ("aivo_ml.acquisition.corpus_downloader", "CorpusAcquisitionRun"),
    "RunOptions": ("aivo_ml.acquisition.corpus_downloader", "RunOptions"),
    "acquire_corpus": ("aivo_ml.acquisition.corpus_downloader", "acquire_corpus"),
    "LandingZone": ("aivo_ml.acquisition.landing_zone", "LandingZone"),
    "open_raw_store": ("aivo_ml.acquisition.landing_zone", "open_raw_store"),
    "RegistryExportRefused": ("aivo_ml.acquisition.registry_export", "RegistryExportRefused"),
    "load_run_bundle": ("aivo_ml.acquisition.registry_export", "load_run_bundle"),
    "render_register_run_sql": (
        "aivo_ml.acquisition.registry_export",
        "render_register_run_sql",
    ),
}


def __getattr__(name: str) -> Any:
    target = _CC24_LAZY_EXPORTS.get(name)
    if target is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    return getattr(importlib.import_module(target[0]), target[1])


__all__ = [
    "AcquisitionPlan",
    "AcquisitionPolicy",
    "AcquisitionReceipt",
    "AcquisitionRefused",
    "ApprovalRecord",
    "ApprovalRefused",
    "CorpusAcquisitionReceipt",
    "CorpusAcquisitionRefused",
    "CorpusAcquisitionRun",
    "HuggingFaceProvider",
    "LandingZone",
    "LocalDirProvider",
    "PlanRefused",
    "RunOptions",
    "acquire",
    "acquire_corpus",
    "apply_approval",
    "freeze_snapshot",
    "load_verified_plan",
    "open_raw_store",
    "verify_cache",
    "verify_offline_load",
    "verify_plan",
]
