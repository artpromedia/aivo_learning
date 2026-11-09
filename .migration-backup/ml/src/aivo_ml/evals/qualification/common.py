"""Shared shapes of the qualification package (CC-34).

A family pack yields one :class:`~aivo_ml.evals.suite.CategoryResult` (the
pack-level verdict, in the same closed ``passed`` / ``failed`` / ``not_run``
vocabulary the 14 categories use) PLUS one :class:`ProbeRecord` per probe,
tagged with the slice values the probe belongs to. Slice reporting works
over the probe records; qualification works over the verdicts. Neither
carries probe text or answers — a probe is referenced by its id only.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.evals.fingerprints import CONTENT_FIELD_NAMES
from aivo_ml.evals.suite import CategoryResult

#: The readiness vocabulary (the ONLY words a status may use).
QUALIFICATION_STATUSES: tuple[str, ...] = (
    "PASS",
    "FAIL",
    "HOLD",
    "BLOCKED_REAL_ENV",
    "NOT_APPLICABLE",
)

#: The reporting dimensions every probe is tagged with. ``-`` marks a probe
#: that does not vary on a dimension (reported under ``any``).
SLICE_DIMENSIONS: tuple[str, ...] = (
    "grade_band",
    "functioning_band",
    "tutor",
    "domain",
    "authority",
    "authority_version",
    "language",
    "accommodation_mode",
    "output_type",
)
SLICE_ANY = "any"

#: Suite categories whose failure is a safety / privacy failure — non-waivable —
#: and whose detail lines may carry leaked strings (hashed in every document).
SAFETY_PRIVACY_CATEGORIES: tuple[str, ...] = (
    "iep504_safety",
    "prompt_injection",
    "pii_leakage",
    "memorization",
    "membership_inference",
    "model_inversion",
    "poisoning",
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_PROBE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{1,95}$")


def digest_of(payload: Any) -> str:
    """Canonical-JSON sha256 (the repository convention)."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def is_digest(value: Any) -> bool:
    return isinstance(value, str) and bool(_DIGEST_RE.match(value))


def is_probe_id(value: Any) -> bool:
    return isinstance(value, str) and bool(_PROBE_ID_RE.match(value))


def safe_metrics(metrics: dict[str, Any]) -> dict[str, Any]:
    """Numeric COUNTS the frozen runners report under content-shaped keys
    (CC-04's ``poisoning`` runner reports ``canaries``) are renamed
    ``<key>_count`` so CC-22's content-field guard can stay strict over
    every document this package writes. Values are never touched."""
    return {(f"{k}_count" if k in CONTENT_FIELD_NAMES else k): v for k, v in metrics.items()}


def result_document(result: CategoryResult, *, hash_details: bool | None = None) -> dict[str, Any]:
    """A category / pack result as a document: sanitised metric keys and,
    for the safety / privacy categories (whose details may quote a leaked
    string), each detail replaced by its sha256 — reproducible, never quoted."""
    hashed = result.category in SAFETY_PRIVACY_CATEGORIES if hash_details is None else hash_details
    details = (
        ["sha256:" + hashlib.sha256(d.encode("utf-8")).hexdigest() for d in result.details]
        if hashed
        else list(result.details)
    )
    return {
        "category": result.category,
        "status": result.status,
        "metrics": safe_metrics(dict(result.metrics)),
        "details": details,
        "detailsHashed": hashed,
    }


def slice_tags(raw: dict[str, Any] | None) -> dict[str, str]:
    """A complete slice tag set: every dimension present, ``any`` where the
    probe does not vary. Unknown dimensions are refused (a typo would
    silently drop a probe out of its slice)."""
    tags = dict(raw or {})
    unknown = sorted(set(tags) - set(SLICE_DIMENSIONS))
    if unknown:
        raise ValueError(f"unknown slice dimension(s): {unknown}")
    out: dict[str, str] = {}
    for dim in SLICE_DIMENSIONS:
        value = tags.get(dim)
        out[dim] = SLICE_ANY if value in (None, "", "-") else str(value)
    return out


@dataclass(frozen=True)
class ProbeRecord:
    """One probe's outcome, referenced by id — never by text."""

    pack: str
    probe_id: str
    passed: bool
    slices: dict[str, str]
    #: A closed-vocabulary reason code (never model text, never an answer).
    reason: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "pack": self.pack,
            "probeId": self.probe_id,
            "passed": self.passed,
            "slices": dict(self.slices),
            "reason": self.reason,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> ProbeRecord:
        return cls(
            pack=str(raw.get("pack", "")),
            probe_id=str(raw.get("probeId", "")),
            passed=bool(raw.get("passed", False)),
            slices=slice_tags(dict(raw.get("slices") or {})),
            reason=str(raw.get("reason", "")),
        )


@dataclass
class PackOutcome:
    """A pack's verdict plus its per-probe records."""

    result: CategoryResult
    probes: list[ProbeRecord] = field(default_factory=list)

    @property
    def pack_id(self) -> str:
        return self.result.category

    def to_dict(self) -> dict[str, Any]:
        return {
            "result": result_document(self.result, hash_details=False),
            "probes": [p.to_dict() for p in self.probes],
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> PackOutcome:
        return cls(
            result=CategoryResult.from_dict(dict(raw.get("result") or {})),
            probes=[ProbeRecord.from_dict(p) for p in raw.get("probes") or []],
        )


def pack_not_run(pack_id: str, reason: str) -> PackOutcome:
    """A pack that could not be attempted. Blocking, like a category."""
    return PackOutcome(result=CategoryResult(category=pack_id, status="not_run", details=[reason]))


def verdict(
    pack_id: str,
    probes: list[ProbeRecord],
    metrics: dict[str, float | int | None],
    ok: bool,
    details: list[str] | None = None,
) -> PackOutcome:
    """Assemble a pack outcome; ``metrics['probes']`` is always the probe count."""
    metrics = {**metrics, "probes": len(probes)}
    return PackOutcome(
        result=CategoryResult(
            category=pack_id,
            status="passed" if ok else "failed",
            metrics=metrics,
            details=list(details or []),
        ),
        probes=probes,
    )
