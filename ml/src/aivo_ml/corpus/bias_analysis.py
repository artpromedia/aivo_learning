"""Bias-analysis reports over corpus distributions (EP-18).

The tutor-agent manifests already carry per-dataset metadata
distributions (language, grade, functioning level, …) that
``tutor_agent.REQUIRED_DISTRIBUTIONS`` validates. This module PRODUCES
the corpus-level report the program's bias review needs on top of them:
counts and proportions across the six program dimensions, with an
explicit ``not_measured`` state for any dimension the corpus metadata
cannot support.

The honesty rule is the design: **a dimension the metadata cannot
measure is reported as ``not_measured`` with the reason — NEVER as a
fabricated zero.** A zero says "we looked and found none"; the shipped
corpus metadata mostly cannot look. Conflating the two is how a bias
review silently passes.

House conventions: stdlib only, issue-list validation, camelCase JSON,
``digest()`` = ``"sha256:" + sha256(canonical JSON)``, deterministic (no
wall clock — the report binds to source manifest digests instead).
"""
from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

#: The six program dimensions every bias analysis must address — each
#: either measured (with real counts) or explicitly not_measured (with
#: the reason the metadata cannot support it).
BIAS_DIMENSIONS: tuple[str, ...] = (
    "multilingual_material",
    "dialect",
    "special_education_content",
    "neurodiversity_representation",
    "non_western_curriculum",
    "parent_authored_material",
)

MEASUREMENT_STATES: tuple[str, ...] = ("measured", "not_measured")

#: A single category holding more than this share of a measured
#: dimension yields a skew warning (prefix ``warning:`` — listed, never
#: silently passed, but not a blocker by itself).
SKEW_WARNING_SHARE: float = 0.8


@dataclass
class BiasDimension:
    """One dimension's measurement: real counts, or an honest refusal.

    ``state == "measured"`` requires non-empty ``counts`` (counted, never
    estimated). ``state == "not_measured"`` requires ``reason`` and
    forbids counts entirely — a not-measured dimension has NO numbers,
    because any number it carried would be fabricated.
    """

    state: str
    counts: dict[str, int] = field(default_factory=dict)
    reason: str = ""

    @property
    def total(self) -> int:
        return sum(self.counts.values())

    def proportions(self) -> dict[str, float]:
        total = self.total
        if total <= 0:
            return {}
        return {k: self.counts[k] / total for k in sorted(self.counts)}

    def to_dict(self) -> dict[str, Any]:
        if self.state == "not_measured":
            return {"state": self.state, "reason": self.reason}
        return {
            "state": self.state,
            "counts": {k: self.counts[k] for k in sorted(self.counts)},
            "proportions": {k: round(v, 6) for k, v in self.proportions().items()},
        }


@dataclass
class BiasAnalysisReport:
    """Corpus-level bias analysis across the six program dimensions."""

    corpus_name: str
    total_examples: int
    source_digests: list[str] = field(default_factory=list)
    dimensions: dict[str, BiasDimension] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "corpusName": self.corpus_name,
            "totalExamples": self.total_examples,
            "sourceDigests": sorted(self.source_digests),
            "dimensions": {
                name: self.dimensions[name].to_dict()
                for name in sorted(self.dimensions)
            },
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not self.corpus_name.strip():
            issues.append("missing-corpus-name")
        if self.total_examples < 0:
            issues.append("negative-total-examples")
        for name in BIAS_DIMENSIONS:
            dim = self.dimensions.get(name)
            if dim is None:
                issues.append(f"dimension-missing:{name}")
                continue
            if dim.state not in MEASUREMENT_STATES:
                issues.append(f"unknown-measurement-state:{name}:{dim.state!r}")
                continue
            if dim.state == "not_measured":
                if dim.counts:
                    issues.append(f"not-measured-with-counts:{name}")
                if not dim.reason.strip():
                    issues.append(f"not-measured-without-reason:{name}")
            else:  # measured
                if not dim.counts:
                    issues.append(f"measured-with-no-counts:{name}")
                for category, count in dim.counts.items():
                    if not isinstance(count, int) or isinstance(count, bool) or count < 0:
                        issues.append(f"non-count-value:{name}:{category}")
        unknown = set(self.dimensions) - set(BIAS_DIMENSIONS)
        if unknown:
            issues.append("unknown-dimensions:" + ",".join(sorted(unknown)))
        return issues


def bias_report_blockers(report: BiasAnalysisReport) -> list[str]:
    """Gate helper for a PRODUCTION-FLOOR corpus. Issue list; entries
    prefixed ``warning:`` are advisory, everything else blocks.

    Blocks when the report is structurally invalid, and when ANY of the
    six dimensions is entirely ``not_measured`` — a production corpus
    whose metadata cannot measure a program dimension must grow the
    metadata, not skip the analysis. A measured-but-skewed dimension
    yields ``warning:skew:...`` entries naming the dominant category and
    its share: reviewers see the skew; nothing about it silently passes.
    """
    issues = list(report.validate())
    for name in BIAS_DIMENSIONS:
        dim = report.dimensions.get(name)
        if dim is None:
            continue  # already a validate() blocker
        if dim.state == "not_measured":
            issues.append(
                f"dimension-not-measured:{name}:"
                f"{dim.reason.strip() or 'no-reason-given'}"
            )
        elif dim.state == "measured":
            for category, share in dim.proportions().items():
                if share > SKEW_WARNING_SHARE:
                    issues.append(
                        f"warning:skew:{name}:{category}:{share:.0%}>"
                        f"{SKEW_WARNING_SHARE:.0%}"
                    )
    return issues


def blocking(issues: list[str]) -> list[str]:
    """The subset of an issue list that actually blocks (drops
    ``warning:``/``info:`` advisory entries)."""
    return [i for i in issues if not i.startswith(("warning:", "info:"))]


def bias_report_from_tutor_manifests(
    corpus_name: str,
    manifests: Mapping[str, Mapping[str, Any]],
) -> BiasAnalysisReport:
    """Build the honest bias report the CURRENT tutor-agent manifests
    support.

    Only two dimensions are measurable from shipped metadata:

      * ``multilingual_material`` — from the ``language`` distribution.
      * ``special_education_content`` — from the ``functioning_level``
        distribution (SUPPORTED-and-below vs STANDARD), a coarse but
        counted proxy.

    The other four are ``not_measured`` with the reason recorded —
    the manifests carry no dialect, neurodiversity, curriculum-origin,
    or authorship metadata, and this builder will not invent any.
    """
    language: dict[str, int] = {}
    functioning: dict[str, int] = {}
    total = 0
    digests: list[str] = []
    for _name, raw in sorted(manifests.items()):
        dists = raw.get("distributions") or {}
        for lang, n in (dists.get("language") or {}).items():
            language[lang] = language.get(lang, 0) + int(n)
        for level, n in (dists.get("functioning_level") or {}).items():
            key = "standard" if level == "STANDARD" else "supported_or_below"
            functioning[key] = functioning.get(key, 0) + int(n)
        total += int(raw.get("example_count") or 0)
        if raw.get("artifact_digest"):
            digests.append(str(raw["artifact_digest"]))

    def unmeasured(missing: str) -> BiasDimension:
        return BiasDimension(
            state="not_measured",
            reason=f"manifest metadata carries no {missing}; "
                   "measuring requires new per-example metadata, not estimation",
        )

    return BiasAnalysisReport(
        corpus_name=corpus_name,
        total_examples=total,
        source_digests=digests,
        dimensions={
            "multilingual_material": BiasDimension(state="measured", counts=language),
            "special_education_content": BiasDimension(state="measured", counts=functioning),
            "dialect": unmeasured("dialect annotation"),
            "neurodiversity_representation": unmeasured(
                "neurodiversity-representation annotation"
            ),
            "non_western_curriculum": unmeasured(
                "curriculum-origin annotation (jurisdiction 'us' covers "
                "locale, not curriculum tradition)"
            ),
            "parent_authored_material": unmeasured(
                "authorship-class annotation (all examples are "
                "repository-authored synthetic trajectories)"
            ),
        },
    )
