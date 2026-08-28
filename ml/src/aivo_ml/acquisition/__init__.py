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

Everything that GATES an acquisition is stdlib-only and importable
without torch, transformers or huggingface_hub; heavyweight imports are
lazy and their absence is a reported outcome, never a silent pass.
"""
from __future__ import annotations

from aivo_ml.acquisition.approvals import ApprovalRecord, ApprovalRefused, apply_approval
from aivo_ml.acquisition.cache import freeze_snapshot, verify_cache
from aivo_ml.acquisition.offline_load import verify_offline_load
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import HuggingFaceProvider, LocalDirProvider
from aivo_ml.acquisition.receipts import AcquisitionReceipt
from aivo_ml.acquisition.service import AcquisitionRefused, acquire

__all__ = [
    "AcquisitionPolicy",
    "AcquisitionReceipt",
    "AcquisitionRefused",
    "ApprovalRecord",
    "ApprovalRefused",
    "HuggingFaceProvider",
    "LocalDirProvider",
    "acquire",
    "apply_approval",
    "freeze_snapshot",
    "verify_cache",
    "verify_offline_load",
]
