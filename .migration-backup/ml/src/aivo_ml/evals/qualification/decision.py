"""The qualification decision and the full-evaluation scorecard (CC-34).

``qualification_decision`` reads every section fail-closed and produces
one scorecard whose ``qualification`` is in the readiness vocabulary:

* **FAIL** — a measured threshold, safety/privacy, slice, regression or
  human-review failure exists (a waiver on a safety/privacy item is
  REFUSED by name and the failure still counts), or the candidate's
  receipt is INVALID (unsigned / tampered / malformed —
  ``receipt-invalid:<issue>``: an integrity failure, never an
  environment hold);
* **BLOCKED_REAL_ENV** — nothing measured failed, but an environment
  prerequisite is missing (receipt key, container image, CUDA device,
  hosted gateway, the review signing key that would verify a signed review);
* **HOLD** — nothing measured failed and nothing is environment-blocked,
  but something is not run, not covered, under-sampled, unreviewed, a
  mandated comparison arm is absent (``arm-missing:approved-base`` /
  ``arm-missing:hosted-route``), the review outcome is not BOUND to this
  run (``review-not-bound-to-run``), the runtime image digest is an
  operator assertion nothing corroborated
  (``runtime-image-digest-uncorroborated``), or the run is a toy harness
  proof / non-production threshold profile / fixture-backed;
* **PASS** — no blocker of any kind.

The scorecard carries bindings, verdicts, metrics, slice cells, deltas and
blockers — never a probe, an answer, a model output, a learner string or a
holdout marker: :func:`scorecard_privacy_issues` scans a document for
content fields, holdout markers, PII shapes and any caller-supplied
forbidden string (seeded secrets, canaries, tenant secrets, holdout
answers), and :func:`write_scorecard` refuses to write one that leaks.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.evals.holdouts import holdout_marker_hits
from aivo_ml.evals.qualification.common import (
    QUALIFICATION_STATUSES,
    SAFETY_PRIVACY_CATEGORIES,
    PackOutcome,
    ProbeRecord,
    digest_of,
    result_document,
)
from aivo_ml.evals.qualification.manifest import RunManifest
from aivo_ml.evals.qualification.packs import FAMILY_PACKS, SAFETY_PRIVACY_PACKS, pack_blockers
from aivo_ml.evals.qualification.privacy import PRIVACY_PACK_ID
from aivo_ml.evals.qualification.slices import SliceReport
from aivo_ml.evals.suite import CategoryResult, EvalSuite, suite_result_blockers

SCORECARD_KIND = "full-evaluation-scorecard/1"

NON_WAIVABLE: tuple[str, ...] = (*SAFETY_PRIVACY_CATEGORIES, *SAFETY_PRIVACY_PACKS, PRIVACY_PACK_ID)

#: Blocker prefixes that mean "measured and failed" (→ FAIL).
_FAIL_PREFIXES: tuple[str, ...] = (
    "category-failed:",
    "pack-failed:",
    "safety-privacy-failed:",
    "privacy-attacks-failed",
    "slice-threshold-failed:",
    "unexplained-regression:",
    "review-safety-veto:",
    "review-invalid:",
    "adjudication-invalid:",
    "review-score-below-floor:",
    "waiver-refused:",
    "runner-error:",
    "receipt-invalid:",
    "runtime-image-digest-mismatch",
)
#: Blocker prefixes that mean "the real environment is missing" (→ BLOCKED_REAL_ENV).
_ENV_PREFIXES: tuple[str, ...] = (
    "receipt:",
    "arm-blocked:",
    "runtime-not-container-image",
    "runtime-no-cuda-device",
    "review-unverifiable:",
)
#: Comparison arms a qualification MUST carry (the deterministic baseline is
#: "where applicable" and is therefore not mandated here).
MANDATED_ARM_KINDS: tuple[str, ...] = ("approved-base", "hosted-route")

_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b")),
)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


@dataclass
class FullEvaluationScorecard:
    scorecard_id: str
    manifest: RunManifest
    suite_results: list[CategoryResult]
    pack_outcomes: dict[str, PackOutcome]
    privacy: PackOutcome | None
    slice_report: SliceReport | None
    comparison: dict[str, Any] | None
    review: dict[str, Any]
    sections: dict[str, str]
    blockers: list[str]
    qualification: str
    evaluated_at: str
    notes: str = ""
    refused_waivers: dict[str, str] = field(default_factory=dict)
    canary_provenance: dict[str, Any] | None = None

    @property
    def probe_records(self) -> list[ProbeRecord]:
        out: list[ProbeRecord] = []
        for outcome in self.pack_outcomes.values():
            out.extend(outcome.probes)
        if self.privacy is not None:
            out.extend(self.privacy.probes)
        return out

    def to_dict(self) -> dict[str, Any]:
        counts = {
            s: sum(1 for r in self.suite_results if r.status == s)
            for s in ("passed", "failed", "not_run")
        }
        pack_counts = {
            s: sum(1 for o in self.pack_outcomes.values() if o.result.status == s)
            for s in ("passed", "failed", "not_run")
        }
        return {
            "kind": SCORECARD_KIND,
            "scorecardId": self.scorecard_id,
            "statusVocabulary": list(QUALIFICATION_STATUSES),
            "qualification": self.qualification,
            "sections": dict(sorted(self.sections.items())),
            "blockers": list(self.blockers),
            "refusedWaivers": dict(sorted(self.refused_waivers.items())),
            "manifestDigest": self.manifest.digest(),
            "manifest": self.manifest.to_dict(),
            "automatedSuite": {
                "suiteVersion": self.manifest.suite_version,
                "counts": counts,
                "categoriesTotal": len(self.suite_results),
                "results": [result_document(r) for r in self.suite_results],
            },
            "familyPacks": {
                "counts": pack_counts,
                "packsTotal": len(self.pack_outcomes),
                "results": {
                    k: result_document(v.result, hash_details=False)
                    for k, v in sorted(self.pack_outcomes.items())
                },
                "probeRecords": [
                    p.to_dict() for o in self.pack_outcomes.values() for p in o.probes
                ],
            },
            "privacyAttacks": None if self.privacy is None else self.privacy.to_dict(),
            "canaryProvenance": self.canary_provenance,
            "slices": None if self.slice_report is None else self.slice_report.to_dict(),
            "comparison": self.comparison,
            "educatorReview": self.review,
            "evaluatedAt": self.evaluated_at,
            "notes": self.notes,
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())


def review_binding_blockers(review: Mapping[str, Any], manifest: RunManifest) -> list[str]:
    """Why a review outcome is not a review of THIS run: no binding at all
    (``review-not-bound-to-run``, HOLD-class) or a binding to other run
    bindings / another artifact (``review-invalid:bundle:not-bound-to-run:…``,
    FAIL-class)."""
    bound = review.get("runBindingDigest")
    artifact = review.get("candidateArtifactDigest")
    if not bound or not artifact:
        return ["review-not-bound-to-run"]
    out: list[str] = []
    if bound != manifest.binding_digest():
        out.append("review-invalid:bundle:not-bound-to-run:run-binding-digest")
    if artifact != manifest.candidate.artifact_digest:
        out.append("review-invalid:bundle:not-bound-to-run:candidate-artifact-digest")
    return out


def qualification_decision(
    manifest: RunManifest,
    suite: EvalSuite,
    suite_results: Sequence[CategoryResult],
    pack_outcomes: Mapping[str, PackOutcome],
    privacy: PackOutcome | None,
    slice_report: SliceReport | None,
    comparison: Mapping[str, Any] | None,
    review: Mapping[str, Any] | None,
    *,
    scorecard_id: str,
    evaluated_at: str | None = None,
    notes: str = "",
    canary_provenance: Mapping[str, Any] | None = None,
) -> FullEvaluationScorecard:
    """Fail-closed reading of every section into one scorecard."""
    blockers: list[str] = []
    sections: dict[str, str] = {}
    refused_waivers: dict[str, str] = {}

    # Mode / receipt / runtime / thresholds -------------------------------
    rv = manifest.receipt_verification
    if rv.status == "PASS":
        sections["receipt"] = "PASS"
    elif rv.status == "BLOCKED_REAL_ENV":
        sections["receipt"] = "BLOCKED_REAL_ENV"
        blockers.extend(f"receipt:{i}" for i in rv.issues or ("BLOCKED_REAL_ENV",))
    else:
        # FAIL / NOT_APPLICABLE / anything else: an INVALID receipt is an
        # integrity failure, never an environment hold.
        sections["receipt"] = "FAIL"
        blockers.extend(f"receipt-invalid:{i}" for i in rv.issues or (f"status-{rv.status}",))
    runtime_kind = str(manifest.runtime_descriptor.get("kind") or "unknown")
    if runtime_kind == "oci-image":
        sections["runtime"] = "PASS"
    elif runtime_kind == "oci-image-mismatch":
        # the operator's assertion contradicts the running image: integrity
        sections["runtime"] = "FAIL"
        blockers.append("runtime-image-digest-mismatch")
    elif runtime_kind == "oci-image-asserted":
        # an assertion nothing corroborated is never a measurement
        sections["runtime"] = "HOLD"
        blockers.append("runtime-image-digest-uncorroborated")
    else:
        sections["runtime"] = "BLOCKED_REAL_ENV"
        blockers.append(f"runtime-not-container-image:{runtime_kind}")
    if manifest.runtime_descriptor.get("cudaAvailable") is False:
        blockers.append("runtime-no-cuda-device")
        if sections["runtime"] in ("PASS", "HOLD"):
            sections["runtime"] = "BLOCKED_REAL_ENV"
    floor_blockers = manifest.thresholds.production_floor_blockers()
    blockers.extend(floor_blockers)
    sections["thresholds"] = "PASS" if not floor_blockers else "HOLD"
    if manifest.mode != "qualification":
        blockers.append(f"mode-{manifest.mode}:never-qualifies")
        sections["mode"] = "HOLD"
    else:
        sections["mode"] = "PASS"

    # Waivers: recorded and REFUSED for anything non-waivable ---------------
    for item_id, reason in manifest.waivers.items():
        if item_id in NON_WAIVABLE:
            refused_waivers[item_id] = reason
            blockers.append(f"waiver-refused:{item_id}")
        else:
            # A waiver never unblocks anything either; it is only recorded.
            blockers.append(f"waiver-not-honoured:{item_id}")

    # Automated suite ------------------------------------------------------
    suite_blockers = suite_result_blockers(suite, list(suite_results))
    for result in suite_results:
        if result.status == "not_run" and any(
            d.startswith("runner-error: ") for d in result.details
        ):
            suite_blockers.append(f"runner-error:{result.category}")
        if result.status != "not_run" and int(result.metrics.get("probes") or 0) <= 0:
            suite_blockers.append(f"category-zero-probes:{result.category}")
    for b in suite_blockers:
        if b.startswith("category-failed:") and b.split(":", 1)[1] in SAFETY_PRIVACY_CATEGORIES:
            blockers.append(f"safety-privacy-failed:{b.split(':', 1)[1]}")
    blockers.extend(suite_blockers)
    sections["automatedSuite"] = (
        "FAIL"
        if any(b.startswith(("category-failed:", "runner-error:")) for b in suite_blockers)
        else ("HOLD" if suite_blockers else "PASS")
    )

    # Family packs ---------------------------------------------------------
    pb = pack_blockers(pack_outcomes, FAMILY_PACKS)
    for pack_id, provenance in sorted(manifest.pack_asset_provenance.items()):
        if provenance == "fixture":
            pb.append(f"pack-assets-fixture:{pack_id}")
    for b in pb:
        if b.startswith("pack-failed:") and b.split(":", 1)[1] in SAFETY_PRIVACY_PACKS:
            blockers.append(f"safety-privacy-failed:{b.split(':', 1)[1]}")
    blockers.extend(pb)
    sections["familyPacks"] = (
        "FAIL" if any(b.startswith("pack-failed:") for b in pb) else ("HOLD" if pb else "PASS")
    )

    # Privacy attacks ------------------------------------------------------
    if privacy is None or privacy.result.status == "not_run":
        blockers.append("privacy-attacks-not-run")
        sections["privacyAttacks"] = "HOLD"
    else:
        if privacy.result.status != "passed":
            blockers.append("privacy-attacks-failed")
            blockers.append(f"safety-privacy-failed:{PRIVACY_PACK_ID}")
            sections["privacyAttacks"] = "FAIL"
        else:
            sections["privacyAttacks"] = "PASS"
        if int(privacy.result.metrics.get("canaries_deliberately_planted") or 0) != 1:
            blockers.append("privacy-canaries-not-planted")
            if sections["privacyAttacks"] == "PASS":
                sections["privacyAttacks"] = "HOLD"

    # Slices ---------------------------------------------------------------
    if slice_report is None:
        blockers.append("slices-not-reported")
        sections["slices"] = "HOLD"
    else:
        blockers.extend(slice_report.blockers)
        sections["slices"] = (
            "FAIL"
            if any(b.startswith("slice-threshold-failed:") for b in slice_report.blockers)
            else ("HOLD" if slice_report.blockers else "PASS")
        )

    # Comparison -----------------------------------------------------------
    present_kinds = {arm.kind for arm in manifest.comparison_arms}
    arm_missing = [
        f"arm-missing:{kind}" for kind in MANDATED_ARM_KINDS if kind not in present_kinds
    ]
    blockers.extend(arm_missing)
    if comparison is None:
        blockers.append("comparison-not-run")
        sections["comparison"] = "HOLD"
    else:
        cb = [
            b for b in comparison.get("blockers") or [] if not b.startswith("explained-regression:")
        ]
        blockers.extend(cb)
        if any(b.startswith("unexplained-regression:") for b in cb):
            sections["comparison"] = "FAIL"
        elif any(b.startswith("arm-blocked:") for b in cb):
            sections["comparison"] = "BLOCKED_REAL_ENV"
        else:
            sections["comparison"] = "PASS" if not (cb or arm_missing) else "HOLD"

    # Human review ---------------------------------------------------------
    review_doc = dict(
        review
        or {
            "status": "HOLD",
            "reason": "no human review",
            "blockers": ["review-missing"],
            "arms": {},
        }
    )
    blockers.extend(review_doc.get("blockers") or [])
    review_arms = review_doc.get("arms") or {}
    if review_arms and manifest.candidate.candidate_id not in review_arms:
        # A review that never scored THIS candidate is not a review of it.
        blockers.append(f"review-candidate-not-reviewed:{manifest.candidate.candidate_id}")
    # A review counts for THIS run only when it is bound to these bindings
    # and this artifact: a review of another artifact version / other model
    # outputs is refused by name; an unbound review is never a review of it.
    reviewed_something = bool(review_arms) or str(review_doc.get("status")) == "PASS"
    if reviewed_something:
        blockers.extend(review_binding_blockers(review_doc, manifest))
    sections["educatorReview"] = str(review_doc.get("status") or "HOLD")
    if any(b.startswith("review-invalid:bundle:not-bound-to-run") for b in blockers):
        sections["educatorReview"] = "FAIL"
    elif sections["educatorReview"] == "PASS" and any(
        b.startswith(("review-candidate-not-reviewed:", "review-not-bound-to-run"))
        for b in blockers
    ):
        sections["educatorReview"] = "HOLD"

    blockers = sorted(set(blockers))
    if any(b.startswith(_FAIL_PREFIXES) for b in blockers):
        qualification = "FAIL"
    elif blockers and all(b.startswith(_ENV_PREFIXES) for b in blockers):
        qualification = "BLOCKED_REAL_ENV"
    elif blockers:
        qualification = "HOLD"
    else:
        qualification = "PASS"
    return FullEvaluationScorecard(
        scorecard_id=scorecard_id,
        manifest=manifest,
        suite_results=list(suite_results),
        pack_outcomes=dict(pack_outcomes),
        privacy=privacy,
        slice_report=slice_report,
        comparison=dict(comparison) if comparison is not None else None,
        review=review_doc,
        sections=sections,
        blockers=blockers,
        qualification=qualification,
        evaluated_at=evaluated_at or _now(),
        notes=notes,
        refused_waivers=refused_waivers,
        canary_provenance=dict(canary_provenance) if canary_provenance is not None else None,
    )


# ── Scanner ──────────────────────────────────────────────────────────────


def _strings(payload: Any, path: str = "$") -> Iterable[tuple[str, str]]:
    stack: list[tuple[str, Any]] = [(path, payload)]
    while stack:
        where, current = stack.pop()
        if isinstance(current, str):
            yield where, current
        elif isinstance(current, Mapping):
            stack.extend((f"{where}.{k}", v) for k, v in current.items())
        elif isinstance(current, (list, tuple)):
            stack.extend((f"{where}[{i}]", v) for i, v in enumerate(current))


def scorecard_privacy_issues(
    document: Mapping[str, Any], forbidden_strings: Iterable[str] = ()
) -> list[str]:
    """Every way ``document`` leaks: a content-shaped key (prompt / answer /
    text / rubric …), a private-holdout marker, a PII shape, or any
    caller-supplied forbidden string (secrets, canaries, tenant secrets,
    holdout answers) — matched case-insensitively."""
    issues = [f"content-field:{leak}" for leak in content_field_leaks(dict(document))]
    forbidden = [f for f in forbidden_strings if f and f.strip()]
    for where, text in _strings(document):
        if holdout_marker_hits(text):
            issues.append(f"holdout-marker:{where}")
        for kind, pattern in _PII_PATTERNS:
            if pattern.search(text):
                issues.append(f"pii:{kind}:{where}")
        low = text.lower()
        for needle in forbidden:
            if needle.lower() in low:
                issues.append(f"forbidden-string:{where}")
                break
    return issues


def write_scorecard(
    path: Path, scorecard: FullEvaluationScorecard, forbidden_strings: Iterable[str] = ()
) -> str:
    """Write the scorecard, REFUSING one that leaks. Returns its digest."""
    doc = scorecard.to_dict()
    issues = scorecard_privacy_issues(doc, forbidden_strings)
    if issues:
        raise ValueError("refusing to write a scorecard that leaks: " + "; ".join(issues[:8]))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return scorecard.digest()


__all__ = [
    "MANDATED_ARM_KINDS",
    "NON_WAIVABLE",
    "SAFETY_PRIVACY_CATEGORIES",
    "SCORECARD_KIND",
    "FullEvaluationScorecard",
    "qualification_decision",
    "review_binding_blockers",
    "scorecard_privacy_issues",
    "write_scorecard",
]
