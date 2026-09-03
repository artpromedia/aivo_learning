"""Immutable runtime bundles (CC-35): export, sign, verify, sync, register.

* :mod:`~aivo_ml.bundle.bundle_builder` — builds a content-addressed bundle
  from a completed SIGNED training receipt (and, in the production mode,
  a PASS CC-34 scorecard): weights or separate safetensors adapter, base
  snapshot ref, tokenizer/processor, model/runtime config, prompt/schema/
  tool versions, licence/attribution, SBOM, vulnerability and provenance
  records, a manifest hashing every file, and a signature;
* :mod:`~aivo_ml.bundle.verify` — the byte-level verifier used before
  upload, after object-store/cache sync and at Pod startup; tampering,
  missing files, mutable tags, revoked sources/base and digest drift are
  FAIL, a signature this host cannot check is BLOCKED_REAL_ENV, never PASS;
* :mod:`~aivo_ml.bundle.store` — the immutable object-store round trip and
  the cache sync that re-verifies with the bundle digest pinned;
* :mod:`~aivo_ml.bundle.registration` — payloads for the EXISTING receipt-
  gated registry, ``offline`` first and ``shadow`` only from a bundle whose
  signed manifest says so;
* :mod:`~aivo_ml.bundle.sbom` — SBOM / vulnerability / provenance records
  that say honestly which tool produced them.

Nothing here promotes anything beyond ``shadow``; canary/production remain
the registry's human-gated decision.
"""

from aivo_ml.bundle.bundle_builder import (
    EXPORT_MODES,
    BundleBuildResult,
    BundleInputs,
    BundleRefused,
    CandidateFiles,
    build_bundle,
    cpu_runtime_posture,
    discover_candidate,
)
from aivo_ml.bundle.registration import (
    offline_gate_evidence,
    registration_payload,
    scorecard_ref,
)
from aivo_ml.bundle.store import (
    BundleLocator,
    bundle_object_keys,
    read_locator,
    sync_bundle_to_cache,
    upload_bundle,
    verify_cache_entry,
    write_locator,
)
from aivo_ml.bundle.verify import (
    BUNDLE_FORMAT,
    BUNDLE_MANIFEST,
    BUNDLE_SIGNATURE,
    REGISTRABLE_STAGES,
    BundleVerification,
    RevocationList,
    readiness_verdict,
    verify_bundle_dir,
)

__all__ = [
    "BUNDLE_FORMAT",
    "BUNDLE_MANIFEST",
    "BUNDLE_SIGNATURE",
    "EXPORT_MODES",
    "REGISTRABLE_STAGES",
    "BundleBuildResult",
    "BundleInputs",
    "BundleLocator",
    "BundleRefused",
    "BundleVerification",
    "CandidateFiles",
    "RevocationList",
    "build_bundle",
    "bundle_object_keys",
    "cpu_runtime_posture",
    "discover_candidate",
    "offline_gate_evidence",
    "read_locator",
    "readiness_verdict",
    "registration_payload",
    "scorecard_ref",
    "sync_bundle_to_cache",
    "upload_bundle",
    "verify_bundle_dir",
    "verify_cache_entry",
    "write_locator",
]
