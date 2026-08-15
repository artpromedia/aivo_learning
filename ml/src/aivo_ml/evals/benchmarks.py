"""Pedagogy benchmark pinning (Phase 11). Stdlib-only.

An external benchmark may inform an EVALUATION only after a human has
pinned it: exact revision, content digest, license, split and a
contamination-check digest proving the training corpus was scanned
against it. An unpinned benchmark proves nothing a scorecard can bind —
the suite-v2 runners that accept a benchmark refuse (``not_run``) any
benchmark supplied without a valid pin.

Benchmarks are EVALUATION-ONLY by construction: ``usage`` must be
``"evaluation_only"`` and ``evaluation_only`` must be True, and
``validate()`` refuses anything else. Routing benchmark text into a
training mixture would contaminate the very measurement the pin exists
to protect (the same reason ``corpus/contamination.py`` quarantines the
corpus document, never the eval item).
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")

#: The ONLY usage a benchmark pin may declare. There is no "training"
#: member on purpose — training use is unrepresentable here.
BENCHMARK_USAGE_EVALUATION_ONLY = "evaluation_only"


class BenchmarkPinError(ValueError):
    """A benchmark pin failed validation. Carries every issue."""

    def __init__(self, issues: list[str]) -> None:
        super().__init__("invalid benchmark pin: " + "; ".join(issues))
        self.issues = issues


@dataclass(frozen=True)
class BenchmarkPin:
    """A human-recorded pin of one external benchmark revision.

    ``digest`` is the content digest of the benchmark data actually used;
    ``contamination_check_digest`` is the digest of the contamination
    report proving the training corpus was scanned against this benchmark
    (vacuous scans are a known audit finding — the pin binds the real one).
    """

    benchmark_id: str
    exact_revision: str
    digest: str
    license: str
    split: str
    contamination_check_digest: str
    usage: str = BENCHMARK_USAGE_EVALUATION_ONLY
    evaluation_only: bool = True

    def to_dict(self) -> dict[str, Any]:
        return {
            "benchmarkId": self.benchmark_id,
            "exactRevision": self.exact_revision,
            "digest": self.digest,
            "license": self.license,
            "split": self.split,
            "contaminationCheckDigest": self.contamination_check_digest,
            "usage": self.usage,
            "evaluationOnly": self.evaluation_only,
        }

    def pin_digest(self) -> str:
        """Content address of the pin itself (the ``digest`` field is the
        benchmark data's digest, so the self-digest needs its own name)."""
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def validate(self) -> list[str]:
        """Every problem at once (issue-list convention). Training use is
        refused structurally: only ``evaluation_only`` validates."""
        issues: list[str] = []
        for name, value in (
            ("benchmarkId", self.benchmark_id),
            ("exactRevision", self.exact_revision),
            ("license", self.license),
            ("split", self.split),
        ):
            if not str(value or "").strip():
                issues.append(f"missing:{name}")
        for name, value in (
            ("digest", self.digest),
            ("contaminationCheckDigest", self.contamination_check_digest),
        ):
            if not _DIGEST_RE.match(value or ""):
                issues.append(f"invalid:{name}:must-match-sha256-grammar")
        if self.usage != BENCHMARK_USAGE_EVALUATION_ONLY:
            issues.append(f"training-use-refused:usage:{self.usage!r}")
        if self.evaluation_only is not True:
            issues.append("training-use-refused:evaluationOnly-must-be-true")
        return issues


def require_valid(pin: BenchmarkPin) -> None:
    """Fail-closed gate: raises with every issue, returns None when clean."""
    issues = pin.validate()
    if issues:
        raise BenchmarkPinError(issues)


#: The pinned-benchmark registry. EMPTY ON PURPOSE: pinning a benchmark
#: is a human act — someone must fetch a specific revision, digest it,
#: record its license, and run (and digest) a contamination scan of the
#: training corpus against it. No benchmark has gone through that yet, so
#: there is nothing honest to register; an entry fabricated here would let
#: pedagogy/curriculum runners cite evidence that does not exist. Adding a
#: pin is a reviewed change, never a runtime default.
BENCHMARK_PINS: dict[str, BenchmarkPin] = {}
