"""Educational-quality classifier reports (EP-17).

A FineWeb-Edu-class classifier scores documents for educational value so
a corpus build can INCLUDE or EXCLUDE them on quality grounds. This
module carries the report document, its content-addressed digest, and
the one safe way to apply it to a corpus manifest.

STRUCTURAL RIGHTS INDEPENDENCE — the point of this module's design:

  * This module imports NO license, rights, or grant machinery and reads
    no rights state. It cannot see rights, so it cannot launder them.
  * :func:`apply_quality_report` may only ANNOTATE a manifest document
    (attach the report digest and per-document decisions). It refuses —
    by raising — to touch any rights/license/grant-shaped field, and it
    proves after the fact that the manifest's rights fields are
    byte-identical before and after.

House conventions: stdlib only, issue-list ``validate()`` (every problem
at once, empty = acceptable), camelCase JSON, ``digest()`` =
``"sha256:" + sha256(canonical JSON)``, deterministic (``generatedAt``
is caller-supplied data, never a wall-clock read inside this module).
"""
from __future__ import annotations

import copy
import hashlib
import json
import math
import re
from collections.abc import Mapping, MutableMapping
from dataclasses import dataclass, field
from typing import Any

QUALITY_DECISIONS: tuple[str, ...] = ("include", "exclude")

#: Field names an educational-quality report must never write through.
#: Shape-matched (not an allowlist of known fields) so a future rights
#: field is protected by default.
_RIGHTS_FIELD_RE = re.compile(
    r"license|licence|rights|grant|revok|tombstone|copyright|consent|permission",
    re.IGNORECASE,
)

#: The key under which annotations are attached.
QUALITY_ANNOTATION_KEY = "eduQuality"


class RightsIndependenceError(RuntimeError):
    """Raised when a quality report is asked to (or would) touch rights
    state. Educational quality can never move a rights field."""


def rights_independence_note() -> str:
    """Why this module is rights-blind, stated for reuse in docs and CLIs.

    FineWeb-Edu-class classifiers score educational value and can never
    approve copyright, license, privacy, or training rights. A document
    with a perfect educational score and no training rights is still
    untrainable; a quality report can only narrow an already-licensed
    corpus, never widen what may be used.
    """
    return (
        "FineWeb-Edu-class classifiers score educational value and can "
        "never approve copyright, license, privacy, or training rights."
    )


@dataclass
class EduQualityDocumentDecision:
    """One scored document: keep it or drop it, and why."""

    doc_id: str
    score: float
    decision: str  # include | exclude
    reason: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "docId": self.doc_id,
            "score": self.score,
            "decision": self.decision,
            "reason": self.reason,
        }


@dataclass
class EduQualityReport:
    """A classifier run over a corpus: which documents it would include.

    ``classifier_digest`` binds the report to the exact classifier
    weights/prompt that ran; ``threshold_version`` binds the include/
    exclude cut to a reviewed threshold document, so two reports are
    comparable only when both match.
    """

    classifier_id: str
    classifier_revision: str
    classifier_digest: str
    threshold_version: str
    language: str
    generated_at: str
    per_document: list[EduQualityDocumentDecision] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "classifierId": self.classifier_id,
            "classifierRevision": self.classifier_revision,
            "classifierDigest": self.classifier_digest,
            "thresholdVersion": self.threshold_version,
            "language": self.language,
            "generatedAt": self.generated_at,
            "perDocument": [
                d.to_dict()
                for d in sorted(self.per_document, key=lambda d: d.doc_id)
            ],
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def validate(self) -> list[str]:
        issues: list[str] = []
        for label, value in (
            ("classifier-id", self.classifier_id),
            ("classifier-revision", self.classifier_revision),
            ("threshold-version", self.threshold_version),
            ("language", self.language),
            ("generated-at", self.generated_at),
        ):
            if not str(value or "").strip():
                issues.append(f"missing-{label}")
        if not str(self.classifier_digest or "").startswith("sha256:"):
            issues.append(f"classifier-digest-not-content-addressed:{self.classifier_digest!r}")
        seen: set[str] = set()
        for doc in self.per_document:
            if not str(doc.doc_id or "").strip():
                issues.append("missing-doc-id")
                continue
            if doc.doc_id in seen:
                issues.append(f"duplicate-doc-id:{doc.doc_id}")
            seen.add(doc.doc_id)
            if doc.decision not in QUALITY_DECISIONS:
                issues.append(f"unknown-decision:{doc.doc_id}:{doc.decision!r}")
            if not isinstance(doc.score, (int, float)) or isinstance(doc.score, bool) \
                    or not math.isfinite(float(doc.score)):
                issues.append(f"non-finite-score:{doc.doc_id}")
            if doc.decision == "exclude" and not doc.reason.strip():
                issues.append(f"exclusion-without-reason:{doc.doc_id}")
        return issues


def _rights_snapshot(doc: Mapping[str, Any]) -> str:
    """Canonical bytes of every rights-shaped field in the document,
    at any depth. Used to PROVE annotation touched none of them."""
    collected: list[tuple[str, Any]] = []

    def walk(node: Any, path: str) -> None:
        if isinstance(node, Mapping):
            for key in sorted(node, key=str):
                child_path = f"{path}/{key}"
                if _RIGHTS_FIELD_RE.search(str(key)):
                    collected.append((child_path, node[key]))
                walk(node[key], child_path)
        elif isinstance(node, (list, tuple)):
            for i, item in enumerate(node):
                walk(item, f"{path}[{i}]")

    walk(doc, "")
    return json.dumps(collected, sort_keys=True, separators=(",", ":"), default=str)


def apply_quality_report(
    manifest_doc: Mapping[str, Any],
    report: EduQualityReport,
    annotation_key: str = QUALITY_ANNOTATION_KEY,
) -> dict[str, Any]:
    """Annotate (never mutate) a manifest document with a quality report.

    Returns a NEW document carrying ``annotation_key`` with the report's
    digest and per-document decisions. The input is not modified.

    Refuses, by raising:

      * :class:`RightsIndependenceError` if ``annotation_key`` is
        rights/license/grant-shaped or already names a rights field —
        quality can only ever narrow, never touch rights
        (:func:`rights_independence_note`).
      * ``ValueError`` if the report fails :meth:`EduQualityReport.validate`
        — an invalid report must not bind to anything.

    After building the annotated copy, the rights fields of the original
    and the copy are re-serialized and compared byte-for-byte; any
    difference raises. This is a structural guarantee, not a convention.
    """
    if _RIGHTS_FIELD_RE.search(annotation_key):
        raise RightsIndependenceError(
            f"refusing to write annotation under rights-shaped key "
            f"{annotation_key!r}: " + rights_independence_note()
        )
    issues = report.validate()
    if issues:
        raise ValueError("invalid quality report: " + "; ".join(issues))

    before = _rights_snapshot(manifest_doc)
    annotated: MutableMapping[str, Any] = copy.deepcopy(dict(manifest_doc))
    annotated[annotation_key] = {
        "reportDigest": report.digest(),
        "classifierId": report.classifier_id,
        "thresholdVersion": report.threshold_version,
        "decisions": {
            d.doc_id: d.decision
            for d in sorted(report.per_document, key=lambda d: d.doc_id)
        },
        "note": rights_independence_note(),
    }
    after = _rights_snapshot(annotated)
    if before != after:
        raise RightsIndependenceError(
            "annotation changed a rights field; refusing to return the result"
        )
    return dict(annotated)
