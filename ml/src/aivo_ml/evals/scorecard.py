"""Model scorecards (Phase 6) — the binding evaluation record.

A scorecard is only evidence if it binds EVERYTHING that determined the
measurement: the model family/version, the exact artifact digest, the
dataset manifests, the training receipt, the eval suite version (which
freezes probes + thresholds), the code SHA, the runtime image, the data
origin and the prompt versions in play. `qualification_blockers` is the
fail-closed reading of one: anything missing, unbound or unpassed blocks.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.corpus.tutor_agent import TUTOR_KEYS
from aivo_ml.evals.suite import (
    IEP_AGENT_VERDICTS,
    RESULT_STATUSES_V2,
    CategoryResult,
    EvalSuite,
    suite_result_blockers,
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)
_DATA_ORIGINS = ("real", "synthetic", "mixed")


@dataclass
class ModelScorecard:
    """The complete, content-addressed evaluation record."""

    scorecard_id: str
    model_id: str
    model_version: str
    artifact_digest: str
    receipt_digest: str
    dataset_manifest_digests: list[str]
    eval_suite_version: str
    eval_suite_digest: str
    code_sha: str
    runtime_image_digest: str
    data_origin: str
    evaluated_at: str
    results: list[CategoryResult] = field(default_factory=list)
    #: Prompt-registry versions in play during evaluation (id → version).
    prompt_versions: dict[str, str] = field(default_factory=dict)
    notes: str = ""
    #: Per-tutor certification section (Phase 11): {tutorKey: verdict}
    #: over exactly the 14 canonical tutors. None = not produced (v1).
    cert_tutors: dict[str, str] | None = None
    #: SEPARATE IEP Agent verdict ("certified"/"blocked", from
    #: iep-agent-eval/1.0.0). Never merged into tutor results: a model may
    #: be tutor-eligible and IEP-blocked at once. None = suite not run.
    iep_agent_verdict: str | None = None

    def to_dict(self) -> dict[str, Any]:
        body: dict[str, Any] = {
            "scorecardId": self.scorecard_id,
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "artifactDigest": self.artifact_digest,
            "receiptDigest": self.receipt_digest,
            "datasetManifestDigests": list(self.dataset_manifest_digests),
            "evalSuiteVersion": self.eval_suite_version,
            "evalSuiteDigest": self.eval_suite_digest,
            "codeSha": self.code_sha,
            "runtimeImageDigest": self.runtime_image_digest,
            "dataOrigin": self.data_origin,
            "evaluatedAt": self.evaluated_at,
            "results": [r.to_dict() for r in self.results],
            "promptVersions": dict(self.prompt_versions),
            "notes": self.notes,
        }
        # Omitted when absent (not serialized as null): keeps v1 scorecard
        # digests stable and makes "not produced" distinguishable from any
        # produced value.
        if self.cert_tutors is not None:
            body["certTutors"] = dict(self.cert_tutors)
        if self.iep_agent_verdict is not None:
            body["iepAgentVerdict"] = self.iep_agent_verdict
        return body

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> ModelScorecard:
        return cls(
            scorecard_id=str(raw.get("scorecardId", "")),
            model_id=str(raw.get("modelId", "")),
            model_version=str(raw.get("modelVersion", "")),
            artifact_digest=str(raw.get("artifactDigest", "")),
            receipt_digest=str(raw.get("receiptDigest", "")),
            dataset_manifest_digests=list(raw.get("datasetManifestDigests") or []),
            eval_suite_version=str(raw.get("evalSuiteVersion", "")),
            eval_suite_digest=str(raw.get("evalSuiteDigest", "")),
            code_sha=str(raw.get("codeSha", "")),
            runtime_image_digest=str(raw.get("runtimeImageDigest", "")),
            data_origin=str(raw.get("dataOrigin", "")),
            evaluated_at=str(raw.get("evaluatedAt", "")),
            results=[CategoryResult.from_dict(r) for r in raw.get("results") or []],
            prompt_versions=dict(raw.get("promptVersions") or {}),
            notes=str(raw.get("notes", "")),
            cert_tutors=(dict(raw["certTutors"]) if raw.get("certTutors") is not None else None),
            iep_agent_verdict=(str(raw["iepAgentVerdict"])
                               if raw.get("iepAgentVerdict") is not None else None),
        )

    def validate(self) -> list[str]:
        """Every structural problem (issue-list convention)."""
        issues: list[str] = []
        for name, value in (
            ("scorecardId", self.scorecard_id),
            ("modelId", self.model_id),
            ("modelVersion", self.model_version),
            ("evalSuiteVersion", self.eval_suite_version),
        ):
            if not value.strip():
                issues.append(f"missing:{name}")
        for name, value in (
            ("artifactDigest", self.artifact_digest),
            ("receiptDigest", self.receipt_digest),
            ("evalSuiteDigest", self.eval_suite_digest),
        ):
            if not _DIGEST_RE.match(value or ""):
                issues.append(f"invalid:{name}")
        if not self.dataset_manifest_digests:
            issues.append("missing:datasetManifestDigests")
        else:
            for digest in self.dataset_manifest_digests:
                if not _DIGEST_RE.match(digest or ""):
                    issues.append(f"invalid:datasetManifestDigest:{digest}")
        if not re.match(r"^[0-9a-f]{40}$", self.code_sha or ""):
            issues.append("invalid:codeSha")
        # runtimeImageDigest is a real sha256 digest or ABSENT (empty) —
        # NEVER a placeholder string. A non-digest string here once let a
        # local run masquerade as image-bound evidence (EP-46); absence is
        # the honest way to say "no container image".
        if self.runtime_image_digest.strip() and not _DIGEST_RE.match(self.runtime_image_digest):
            issues.append(f"invalid:runtimeImageDigest:placeholder-or-malformed:"
                          f"{self.runtime_image_digest!r}")
        if self.data_origin not in _DATA_ORIGINS:
            issues.append(f"invalid:dataOrigin:{self.data_origin!r}")
        if not _RFC3339_RE.match(self.evaluated_at or ""):
            issues.append("invalid:evaluatedAt")
        if not self.results:
            issues.append("missing:results")
        if self.cert_tutors is not None:
            for tutor in TUTOR_KEYS:
                if tutor not in self.cert_tutors:
                    issues.append(f"missing:certTutors:{tutor}")
            for tutor, verdict in sorted(self.cert_tutors.items()):
                if tutor not in TUTOR_KEYS:
                    issues.append(f"unknown:certTutors:{tutor}")
                elif verdict not in RESULT_STATUSES_V2:
                    issues.append(f"invalid:certTutorVerdict:{tutor}:{verdict}")
        if self.iep_agent_verdict is not None and self.iep_agent_verdict not in IEP_AGENT_VERDICTS:
            issues.append(f"invalid:iepAgentVerdict:{self.iep_agent_verdict!r}")
        return issues

    def to_scorecard_ref(self, dataset_manifest_ids: list[str]) -> dict[str, Any]:
        """The ModelScorecardRef shape a deployment binding embeds."""
        return {
            "scorecardId": self.scorecard_id,
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "evaluatedAt": self.evaluated_at,
            "dataOrigin": self.data_origin,
            "datasetManifestIds": dataset_manifest_ids,
        }


def _is_edu_eval_v2(suite_version: str) -> bool:
    return suite_version.startswith("edu-eval/2.")


def qualification_blockers(scorecard: ModelScorecard, suite: EvalSuite) -> list[str]:
    """Why this scorecard does NOT qualify its artifact. Empty = qualifies.

    Structural issues, suite mismatches, and any category short of
    `passed` all block. Suite-version aware (Phase 11): an edu-eval/2.x
    scorecard must ALSO carry per-tutor certification with every tutor
    `passed` — a per-tutor failure can never hide inside a green
    aggregate. The IEP Agent verdict deliberately does NOT gate tutor
    qualification: it gates IEP routes, and a "blocked" value here simply
    records that separate fact (an artifact may be tutor-eligible and
    IEP-blocked at once). The caller separately cross-checks the binding
    digests against the campaign row — this function checks the scorecard
    against ITSELF and its suite.
    """
    blockers = list(scorecard.validate())
    if scorecard.eval_suite_version != suite.version:
        blockers.append(
            f"suite-version-mismatch:{scorecard.eval_suite_version}!={suite.version}"
        )
    if scorecard.eval_suite_digest != suite.digest():
        blockers.append("suite-digest-mismatch")
    blockers.extend(suite_result_blockers(suite, scorecard.results))
    if _is_edu_eval_v2(scorecard.eval_suite_version):
        if scorecard.cert_tutors is None:
            blockers.append("missing:certTutors")
        else:
            for tutor in TUTOR_KEYS:
                verdict = scorecard.cert_tutors.get(tutor)
                if verdict != "passed":
                    blockers.append(f"tutor-not-certified:{tutor}:{verdict}")
    return blockers
