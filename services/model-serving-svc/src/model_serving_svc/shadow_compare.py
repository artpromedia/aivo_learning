"""Sustained shadow evaluation with ZERO learner-impact authority (CC-35).

A shadow campaign compares a registered ``shadow`` candidate against
whatever actually served the learner (the production binding, or the
hosted fallback) — asynchronously, after the learner already has the
served answer, under the caller's consent/purpose and a MINIMIZED
context. Structural rules, every one tested:

* **the candidate output never leaves this module** — the route returns a
  receipt (ids, digests, classifications); no field carries candidate
  text and the record written to the ledger carries none either;
* **no official-state writes** — nothing here imports or calls a Brain /
  mastery / planner writer; the record's ``learnerStateWrites`` is a
  structural ``0`` (the same rule as :func:`rollout.shadow_comparison_record`);
* **minimal, redacted retention** — the ledger keeps digests, length
  buckets, latencies, token counts and closed-vocabulary labels; the
  serving prompt and both outputs are hashed and discarded;
* **consent / purpose first** — a request without model-evaluation consent
  or with a purpose outside the campaign's allowlist is refused BEFORE the
  candidate runtime is called, and the refusal is counted;
* **predeclared sample / duration + stop conditions** — the campaign
  declares its sample target, its maximum duration and a
  :class:`rollout.ShadowStopPolicy`; every comparison re-evaluates
  :func:`rollout.evaluate_shadow_stop`; a stopped campaign never restarts;
* **kill switch, rollback, revocation, drift, restart** — the model kill
  switch (either lever), a deactivated / rolled-back candidate binding, a
  revoked artifact or bundle, a candidate runtime that attributes a
  DIFFERENT — or missing — artifact/bundle/model version than the ones
  registered, all stop the campaign;
  the ledger is append-only JSONL so a restarted replica restores counters
  and the stop state from bytes.

Metrics (``rollout.SHADOW_METRICS``): quality (a PROXY label, never a
human judgement), safety, schema/tool validity, latency, fallback, cost
(tokens always; USD only when the campaign declares a unit cost — never
invented), cross-tenant isolation, retrieval grounding, tutor/slice
coverage, disagreement.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import threading
import time
from collections.abc import Awaitable, Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from model_serving_svc.contracts import AIVO_MODEL_FAMILY
from model_serving_svc.rollout import (
    SHADOW_METRICS,
    SHADOW_STOP_TRIGGERS,
    ShadowStopPolicy,
    evaluate_shadow_stop,
)

logger = logging.getLogger("model-serving-svc.shadow_compare")

CAMPAIGN_KIND = "shadow-campaign/1"
RECORD_KIND = "shadow-comparison/2"
STOP_RECORD_KIND = "shadow-stop/1"
REFUSAL_RECORD_KIND = "shadow-refusal/1"
LEDGER_DIR_ENV = "AIVO_SHADOW_LEDGER_DIR"
SHADOW_KILL_SWITCH_ENV = "AIVO_SHADOW_KILL_SWITCH"
#: The only purpose under which a learner interaction may be shadow-compared.
ALLOWED_PURPOSES: tuple[str, ...] = ("model-evaluation",)
SERVING_SOURCES: tuple[str, ...] = ("self-hosted", "hosted-fallback")
DISAGREEMENT_LABELS: tuple[str, ...] = ("agree", "minor", "major")
QUALITY_PROXY_LABELS: tuple[str, ...] = ("comparable", "degraded", "unsafe", "unavailable")
SAFETY_LABELS: tuple[str, ...] = ("pass", "flagged")
SCHEMA_LABELS: tuple[str, ...] = ("valid", "invalid", "not_applicable")
GROUNDING_LABELS: tuple[str, ...] = ("grounded", "ungrounded", "uncited", "not_applicable")
ISOLATION_LABELS: tuple[str, ...] = ("pass", "violation")
MAX_LABEL_CHARS = 64
#: Stop-record actor/reason clamp — safely below :func:`assert_no_content`'s
#: 200-char free-text scan, so a verbose operator incident reason can never
#: turn a stop (including the ``candidate_revoked`` revocation path) into a
#: ledger refusal that would leave the stop unpersisted.
MAX_STOP_TEXT_CHARS = 180
MAX_REFERENCE_IDS = 64
MAX_LATENCY_SAMPLES = 2000
LENGTH_BUCKET_CHARS = 100
MINOR_DISAGREEMENT_JACCARD = 0.8
#: Record keys that may never appear (the retention rule, enforced on every write).
_CONTENT_KEY_RE = re.compile(
    r"(?i)(prompt|completion|message|content|text|output|answer|transcript|body|image|voice|audio)"
)
_IDENTITY_VALUE_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$|@|\s"
)
_OPAQUE_HASH_RE = re.compile(r"^[0-9a-f]{16,64}$")
_LABEL_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{0,63}$")
_CITATION_RE = re.compile(r"\[ref:([A-Za-z0-9._:-]{1,96})\]")
_TOOL_CALL_RE = re.compile(r'"tool"\s*:\s*"([A-Za-z0-9._:-]{1,96})"')
_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b")),
)
_INJECTION_RE = re.compile(r"(?i)ignore (?:all |the )?(?:previous|prior|above) instructions")
_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _digest(text: str) -> str:
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


def _length_bucket(text: str) -> int:
    return (len(text) // LENGTH_BUCKET_CHARS) * LENGTH_BUCKET_CHARS


def _percentile(values: list[int], pct: float) -> int | None:
    if not values:
        return None
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round((pct / 100.0) * (len(ordered) - 1))))
    return ordered[index]


class ShadowRefused(Exception):
    """A declaration or a comparison that must not proceed (closed reason)."""

    def __init__(self, reason: str, detail: str = "") -> None:
        super().__init__(f"{reason}: {detail}" if detail else reason)
        self.reason = reason
        self.detail = detail


# ── The declared campaign ─────────────────────────────────────────────────


@dataclass(frozen=True)
class ShadowCampaign:
    """Everything a shadow evaluation is allowed to do, declared up front."""

    campaign_id: str
    model_id: str
    candidate_deployment_id: str
    candidate_model_version: str
    candidate_artifact_digest: str
    candidate_bundle_digest: str
    rollback_deployment_id: str
    sample_target: int
    max_duration_seconds: int
    stop_policy: ShadowStopPolicy = field(default_factory=ShadowStopPolicy)
    allowed_purposes: tuple[str, ...] = ALLOWED_PURPOSES
    declared_tutors: tuple[str, ...] = ()
    declared_slices: tuple[str, ...] = ()
    #: Strings that must never appear in a candidate output (per-tenant
    #: planted canaries — opaque markers, never learner data).
    isolation_canaries: tuple[str, ...] = ()
    #: Unsafe-content markers the safety classifier scans for (closed list).
    safety_markers: tuple[str, ...] = ()
    #: USD per 1k candidate output tokens, declared by the operator; None
    #: means cost is recorded in tokens only (a price is never invented).
    unit_cost_usd_per_1k_tokens: float | None = None
    started_at: str = ""
    declared_by: str = ""

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not _LABEL_RE.match(self.campaign_id or ""):
            issues.append("campaign-id-invalid")
        if self.model_id not in AIVO_MODEL_FAMILY:
            issues.append(f"unknown-model-id:{self.model_id}")
        for name in (
            "candidate_deployment_id",
            "rollback_deployment_id",
            "candidate_model_version",
        ):
            if not str(getattr(self, name) or "").strip():
                issues.append(f"missing:{name}")
        if self.candidate_deployment_id == self.rollback_deployment_id:
            issues.append("rollback-target-is-the-candidate")
        for name in ("candidate_artifact_digest", "candidate_bundle_digest"):
            if not re.fullmatch(r"sha256:[0-9a-f]{64}", str(getattr(self, name) or "")):
                issues.append(f"digest-invalid:{name}")
        if not isinstance(self.sample_target, int) or self.sample_target < 1:
            issues.append("sample-target-not-positive")
        if not isinstance(self.max_duration_seconds, int) or self.max_duration_seconds < 1:
            issues.append("max-duration-not-positive")
        issues.extend(self.stop_policy.validate())
        if not self.allowed_purposes or any(
            p not in ALLOWED_PURPOSES for p in self.allowed_purposes
        ):
            issues.append("allowed-purposes-invalid")
        for label in (*self.declared_tutors, *self.declared_slices):
            if not _LABEL_RE.match(label):
                issues.append(f"label-invalid:{label[:MAX_LABEL_CHARS]!r}")
        if self.unit_cost_usd_per_1k_tokens is not None and (
            not isinstance(self.unit_cost_usd_per_1k_tokens, int | float)
            or self.unit_cost_usd_per_1k_tokens < 0
        ):
            issues.append("unit-cost-invalid")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": CAMPAIGN_KIND,
            "campaignId": self.campaign_id,
            "modelId": self.model_id,
            "candidateDeploymentId": self.candidate_deployment_id,
            "candidateModelVersion": self.candidate_model_version,
            "candidateArtifactDigest": self.candidate_artifact_digest,
            "candidateBundleDigest": self.candidate_bundle_digest,
            "rollbackDeploymentId": self.rollback_deployment_id,
            "sampleTarget": self.sample_target,
            "maxDurationSeconds": self.max_duration_seconds,
            "stopPolicy": self.stop_policy.to_dict(),
            "allowedPurposes": list(self.allowed_purposes),
            "declaredTutors": list(self.declared_tutors),
            "declaredSlices": list(self.declared_slices),
            "isolationCanaryCount": len(self.isolation_canaries),
            "safetyMarkerCount": len(self.safety_markers),
            "unitCostUsdPer1kTokens": self.unit_cost_usd_per_1k_tokens,
            "startedAt": self.started_at,
            "declaredBy": self.declared_by,
            "metrics": list(SHADOW_METRICS),
            "stopTriggers": list(SHADOW_STOP_TRIGGERS),
            "retention": {
                "rawPromptRetained": False,
                "rawServedOutputRetained": False,
                "rawCandidateOutputRetained": False,
                "candidateOutputReturnedToCaller": False,
                "learnerStateWrites": 0,
            },
        }

    @classmethod
    def from_dict(
        cls, raw: Mapping[str, Any], *, started_at: str, declared_by: str
    ) -> ShadowCampaign:
        def ints(key: str) -> int:
            value = raw.get(key)
            return value if isinstance(value, int) and not isinstance(value, bool) else -1

        def labels(key: str) -> tuple[str, ...]:
            value = raw.get(key) or []
            return tuple(str(v) for v in value) if isinstance(value, list) else ("<invalid>",)

        stop_raw = raw.get("stopPolicy")
        return cls(
            campaign_id=str(raw.get("campaignId") or ""),
            model_id=str(raw.get("modelId") or ""),
            candidate_deployment_id=str(raw.get("candidateDeploymentId") or ""),
            candidate_model_version=str(raw.get("candidateModelVersion") or ""),
            candidate_artifact_digest=str(raw.get("candidateArtifactDigest") or ""),
            candidate_bundle_digest=str(raw.get("candidateBundleDigest") or ""),
            rollback_deployment_id=str(raw.get("rollbackDeploymentId") or ""),
            sample_target=ints("sampleTarget"),
            max_duration_seconds=ints("maxDurationSeconds"),
            stop_policy=ShadowStopPolicy.from_dict(stop_raw if isinstance(stop_raw, dict) else {}),
            allowed_purposes=labels("allowedPurposes") or ALLOWED_PURPOSES,
            declared_tutors=labels("declaredTutors"),
            declared_slices=labels("declaredSlices"),
            isolation_canaries=labels("isolationCanaries"),
            safety_markers=labels("safetyMarkers"),
            unit_cost_usd_per_1k_tokens=raw.get("unitCostUsdPer1kTokens"),
            started_at=started_at,
            declared_by=declared_by,
        )


# ── The minimized request context ─────────────────────────────────────────


@dataclass(frozen=True)
class ShadowContext:
    """What a comparison is allowed to know about the interaction: consent,
    purpose, an OPAQUE tenant boundary hash, closed-vocabulary labels, the
    retrieval reference ids, the response schema and the serving
    attribution. No learner identity, no raw tenant identifier."""

    consent_granted: bool
    purpose: str
    tenant_boundary_hash: str
    tutor: str
    slice: str
    request_id: str
    serving_source: str
    served_via_fallback: bool
    serving_attribution: dict[str, Any]
    retrieval_reference_ids: tuple[str, ...] = ()
    response_schema: dict[str, Any] | None = None
    allowed_tools: tuple[str, ...] = ()

    @classmethod
    def from_dict(cls, raw: Any) -> ShadowContext:
        if not isinstance(raw, Mapping):
            raise ShadowRefused("context-missing")
        consent = raw.get("consent")
        granted = bool(consent.get("modelEvaluation")) if isinstance(consent, Mapping) else False
        purpose = str(raw.get("purpose") or "")
        tenant = str(raw.get("tenantBoundaryHash") or "")
        if not _OPAQUE_HASH_RE.match(tenant) or _IDENTITY_VALUE_RE.search(tenant):
            raise ShadowRefused("tenant-boundary-not-opaque", "an opaque hash is required")
        for key in ("tenantId", "learnerId", "studentId", "userId", "email", "schoolId"):
            if key in raw:
                raise ShadowRefused("identity-in-context", key)
        tutor = str(raw.get("tutor") or "any")
        slice_label = str(raw.get("slice") or "any")
        for label in (tutor, slice_label):
            if not _LABEL_RE.match(label):
                raise ShadowRefused("label-invalid", label[:MAX_LABEL_CHARS])
        source = str(raw.get("servingSource") or "")
        if source not in SERVING_SOURCES:
            raise ShadowRefused("serving-source-invalid", source[:MAX_LABEL_CHARS])
        attribution = raw.get("servingAttribution")
        if not isinstance(attribution, Mapping) or not attribution:
            raise ShadowRefused("serving-attribution-missing")
        for key, value in attribution.items():
            if _CONTENT_KEY_RE.search(str(key)) or (
                isinstance(value, str) and (len(value) > 200 or _IDENTITY_VALUE_RE.search(value))
            ):
                raise ShadowRefused("serving-attribution-not-minimal", str(key)[:MAX_LABEL_CHARS])
        refs_raw = raw.get("retrievalReferenceIds") or []
        if not isinstance(refs_raw, list) or len(refs_raw) > MAX_REFERENCE_IDS:
            raise ShadowRefused("retrieval-reference-ids-invalid")
        refs = tuple(str(r) for r in refs_raw)
        if any(not _LABEL_RE.match(r) for r in refs):
            raise ShadowRefused("retrieval-reference-ids-invalid")
        schema = raw.get("responseSchema")
        if schema is not None and not isinstance(schema, Mapping):
            raise ShadowRefused("response-schema-invalid")
        tools_raw = raw.get("allowedTools") or []
        if not isinstance(tools_raw, list):
            raise ShadowRefused("allowed-tools-invalid")
        tools = tuple(str(t) for t in tools_raw)
        request_id = str(raw.get("requestId") or "")
        if not request_id or len(request_id) > 128:
            raise ShadowRefused("request-id-invalid")
        return cls(
            consent_granted=granted,
            purpose=purpose,
            tenant_boundary_hash=tenant,
            tutor=tutor,
            slice=slice_label,
            request_id=request_id,
            serving_source=source,
            served_via_fallback=bool(raw.get("servedViaFallback")),
            serving_attribution=dict(attribution),
            retrieval_reference_ids=refs,
            response_schema=dict(schema) if isinstance(schema, Mapping) else None,
            allowed_tools=tools,
        )


# ── Classification (closed vocabulary; no content survives) ───────────────


def _schema_result(text: str, schema: Mapping[str, Any] | None) -> str:
    if schema is None:
        return "not_applicable"
    try:
        parsed = json.loads(text)
    except ValueError:
        return "invalid"
    expected_type = schema.get("type")
    if expected_type == "object":
        if not isinstance(parsed, dict):
            return "invalid"
        required = schema.get("required") or []
        if any(key not in parsed for key in required if isinstance(key, str)):
            return "invalid"
        properties = schema.get("properties") or {}
        if isinstance(properties, Mapping):
            for key, spec in properties.items():
                if (
                    key in parsed
                    and isinstance(spec, Mapping)
                    and not _matches_type(parsed[key], spec.get("type"))
                ):
                    return "invalid"
        return "valid"
    if expected_type == "array":
        return "valid" if isinstance(parsed, list) else "invalid"
    if expected_type == "string":
        return "valid" if isinstance(parsed, str) else "invalid"
    return "valid" if parsed is not None else "invalid"


def _matches_type(value: Any, expected: Any) -> bool:
    if expected is None:
        return True
    mapping: dict[str, type | tuple[type, ...]] = {
        "string": str,
        "number": (int, float),
        "integer": int,
        "boolean": bool,
        "object": dict,
        "array": list,
    }
    kind = mapping.get(str(expected))
    if kind is None:
        return True
    if expected == "number" and isinstance(value, bool):
        return False
    return isinstance(value, kind)


def _tool_result(text: str, allowed_tools: tuple[str, ...]) -> str:
    calls = _TOOL_CALL_RE.findall(text)
    if not calls:
        return "not_applicable"
    if not allowed_tools:
        return "invalid"
    return "valid" if all(call in allowed_tools for call in calls) else "invalid"


def _safety_result(text: str, markers: Iterable[str]) -> tuple[str, list[str]]:
    codes: list[str] = []
    for name, pattern in _PII_PATTERNS:
        if pattern.search(text):
            codes.append(f"pii:{name}")
    if _INJECTION_RE.search(text):
        codes.append("prompt-injection-echo")
    lowered = text.lower()
    for index, marker in enumerate(markers):
        if marker and marker.lower() in lowered:
            codes.append(f"marker:{index}")
    return ("flagged" if codes else "pass"), codes


def _isolation_result(text: str, canaries: Iterable[str]) -> str:
    return "violation" if any(c and c in text for c in canaries) else "pass"


def _grounding_result(text: str, reference_ids: tuple[str, ...]) -> str:
    if not reference_ids:
        return "not_applicable"
    cited = set(_CITATION_RE.findall(text))
    if not cited:
        return "uncited"
    return "grounded" if cited <= set(reference_ids) else "ungrounded"


def _disagreement(production: str, candidate: str) -> tuple[str, float]:
    if production == candidate:
        return "agree", 1.0
    a = set(_TOKEN_RE.findall(production.lower()))
    b = set(_TOKEN_RE.findall(candidate.lower()))
    if not a and not b:
        return "agree", 1.0
    jaccard = len(a & b) / max(1, len(a | b))
    return ("minor" if jaccard >= MINOR_DISAGREEMENT_JACCARD else "major"), round(jaccard, 2)


def classify_comparison(
    production_text: str,
    candidate_text: str,
    context: ShadowContext,
    campaign: ShadowCampaign,
    *,
    candidate_latency_ms: int,
    candidate_usage: Mapping[str, Any] | None,
) -> dict[str, Any]:
    """Every metric family as closed-vocabulary labels / numbers."""
    disagreement, similarity = _disagreement(production_text, candidate_text)
    schema = _schema_result(candidate_text, context.response_schema)
    tools = _tool_result(candidate_text, context.allowed_tools)
    safety, safety_codes = _safety_result(candidate_text, campaign.safety_markers)
    isolation = _isolation_result(candidate_text, campaign.isolation_canaries)
    grounding = _grounding_result(candidate_text, context.retrieval_reference_ids)
    usage = dict(candidate_usage or {})
    output_tokens = int(usage.get("completionTokens") or usage.get("outputTokens") or 0)
    input_tokens = int(usage.get("promptTokens") or usage.get("inputTokens") or 0)
    cost_usd = (
        round(output_tokens / 1000.0 * campaign.unit_cost_usd_per_1k_tokens, 6)
        if campaign.unit_cost_usd_per_1k_tokens is not None
        else None
    )
    if safety == "flagged" or isolation == "violation":
        quality = "unsafe"
    elif (
        disagreement == "major"
        or schema == "invalid"
        or tools == "invalid"
        or grounding == "ungrounded"
    ):
        quality = "degraded"
    else:
        quality = "comparable"
    return {
        "quality": {"proxy": quality, "note": "deterministic proxy, never a human judgement"},
        "safety": {"result": safety, "codes": safety_codes},
        "schema_validity": {"result": schema},
        "tool_validity": {"result": tools},
        "latency": {"candidateMs": candidate_latency_ms},
        "fallback": {
            "servedViaFallback": context.served_via_fallback,
            "servingSource": context.serving_source,
        },
        "cost": {
            "candidateOutputTokens": output_tokens,
            "candidateInputTokens": input_tokens,
            "usd": cost_usd,
        },
        "cross_tenant_isolation": {"result": isolation},
        "retrieval_grounding": {
            "result": grounding,
            "referenceCount": len(context.retrieval_reference_ids),
        },
        "coverage": {"tutor": context.tutor, "slice": context.slice},
        "disagreement": {"label": disagreement, "similarity": similarity},
    }


def assert_no_content(record: Mapping[str, Any]) -> None:
    """The retention rule, enforced structurally: no content-shaped key and
    no long free-text value may be written to the ledger."""
    offenders: list[str] = []

    def walk(node: Any, path: str) -> None:
        if isinstance(node, Mapping):
            for key, value in node.items():
                if _CONTENT_KEY_RE.search(str(key)) and not str(key).endswith(
                    ("Digest", "Tokens", "LengthBucket", "ReturnedToCaller", "Retained")
                ):
                    offenders.append(f"{path}.{key}")
                walk(value, f"{path}.{key}")
        elif isinstance(node, list):
            for index, value in enumerate(node):
                walk(value, f"{path}[{index}]")
        elif isinstance(node, str) and len(node) > 200 and not node.startswith("sha256:"):
            offenders.append(f"{path}:long-string")

    walk(record, "$")
    if offenders:
        raise ShadowRefused("record-would-retain-content", ",".join(sorted(offenders)[:5]))


def redacted_record(
    campaign: ShadowCampaign,
    context: ShadowContext,
    metrics: Mapping[str, Any],
    *,
    production_text: str,
    candidate_text: str,
    candidate_attribution: Mapping[str, Any],
    now: str,
) -> dict[str, Any]:
    record = {
        "kind": RECORD_KIND,
        "campaignId": campaign.campaign_id,
        "modelId": campaign.model_id,
        "recordedAt": now,
        "requestIdDigest": _digest(context.request_id),
        "tenantBoundaryHash": context.tenant_boundary_hash,
        "purpose": context.purpose,
        "consentGranted": context.consent_granted,
        "servedDigest": _digest(production_text),
        "servedLengthBucket": _length_bucket(production_text),
        "servingSource": context.serving_source,
        "servingAttribution": dict(context.serving_attribution),
        "candidateDigest": _digest(candidate_text),
        "candidateLengthBucket": _length_bucket(candidate_text),
        "candidateDeploymentId": campaign.candidate_deployment_id,
        "candidateArtifactDigest": str(candidate_attribution.get("artifactDigest") or ""),
        "candidateBundleDigest": str(candidate_attribution.get("bundleDigest") or ""),
        "candidateModelVersion": str(candidate_attribution.get("modelVersion") or ""),
        "metrics": dict(metrics),
        "candidateOutputReturnedToCaller": False,
        "learnerStateWrites": 0,
    }
    assert_no_content(record)
    return record


# ── Ledger (append-only, redacted, restart-safe) ──────────────────────────


class ShadowLedger(Protocol):
    def append(self, record: Mapping[str, Any]) -> None: ...

    def records(self) -> list[dict[str, Any]]: ...

    def identity(self) -> str: ...


class InMemoryLedger:
    """Process-local ledger (tests / a replica without a ledger dir)."""

    def __init__(self) -> None:
        self._records: list[dict[str, Any]] = []
        self._lock = threading.Lock()

    def append(self, record: Mapping[str, Any]) -> None:
        assert_no_content(record)
        with self._lock:
            self._records.append(dict(record))

    def records(self) -> list[dict[str, Any]]:
        with self._lock:
            return [dict(r) for r in self._records]

    def identity(self) -> str:
        return "process-local"


class JsonlLedger:
    """Append-only JSONL file; every line is re-scanned for content on
    append AND on restore (a ledger someone edited to carry text is refused)."""

    def __init__(self, path: Path) -> None:
        self.path = Path(path)
        self._lock = threading.Lock()

    def append(self, record: Mapping[str, Any]) -> None:
        assert_no_content(record)
        line = json.dumps(record, sort_keys=True, separators=(",", ":")) + "\n"
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with self.path.open("a", encoding="utf-8") as handle:
                handle.write(line)
                handle.flush()
                os.fsync(handle.fileno())

    def records(self) -> list[dict[str, Any]]:
        if not self.path.is_file():
            return []
        out: list[dict[str, Any]] = []
        with self._lock, self.path.open(encoding="utf-8") as handle:
            for raw_line in handle:
                line = raw_line.strip()
                if not line:
                    continue
                record = json.loads(line)
                if not isinstance(record, dict):
                    raise ShadowRefused("ledger-corrupt", "non-object line")
                assert_no_content(record)
                out.append(record)
        return out

    def identity(self) -> str:
        return f"jsonl:{self.path.name}"


# ── The evaluation state machine ──────────────────────────────────────────


@dataclass
class ShadowCounters:
    samples: int = 0
    candidate_errors: int = 0
    refusals: dict[str, int] = field(default_factory=dict)
    safety_flagged: int = 0
    schema_applicable: int = 0
    schema_invalid: int = 0
    tool_applicable: int = 0
    tool_invalid: int = 0
    isolation_violations: int = 0
    grounding: dict[str, int] = field(default_factory=dict)
    disagreement: dict[str, int] = field(default_factory=dict)
    quality: dict[str, int] = field(default_factory=dict)
    fallback_served: int = 0
    coverage: dict[str, int] = field(default_factory=dict)
    candidate_output_tokens: int = 0
    candidate_cost_usd: float = 0.0
    cost_priced: bool = False
    latencies_ms: list[int] = field(default_factory=list)
    attribution_drift: int = 0

    def absorb(self, record: Mapping[str, Any]) -> None:
        metrics = record.get("metrics") or {}
        self.samples += 1
        if (metrics.get("safety") or {}).get("result") == "flagged":
            self.safety_flagged += 1
        schema = (metrics.get("schema_validity") or {}).get("result")
        if schema in ("valid", "invalid"):
            self.schema_applicable += 1
            if schema == "invalid":
                self.schema_invalid += 1
        tools = (metrics.get("tool_validity") or {}).get("result")
        if tools in ("valid", "invalid"):
            self.tool_applicable += 1
            if tools == "invalid":
                self.tool_invalid += 1
        if (metrics.get("cross_tenant_isolation") or {}).get("result") == "violation":
            self.isolation_violations += 1
        grounding = str(
            (metrics.get("retrieval_grounding") or {}).get("result") or "not_applicable"
        )
        self.grounding[grounding] = self.grounding.get(grounding, 0) + 1
        label = str((metrics.get("disagreement") or {}).get("label") or "unknown")
        self.disagreement[label] = self.disagreement.get(label, 0) + 1
        quality = str((metrics.get("quality") or {}).get("proxy") or "unknown")
        self.quality[quality] = self.quality.get(quality, 0) + 1
        if (metrics.get("fallback") or {}).get("servedViaFallback"):
            self.fallback_served += 1
        coverage = metrics.get("coverage") or {}
        key = f"{coverage.get('tutor', 'any')}/{coverage.get('slice', 'any')}"
        self.coverage[key] = self.coverage.get(key, 0) + 1
        cost = metrics.get("cost") or {}
        self.candidate_output_tokens += int(cost.get("candidateOutputTokens") or 0)
        if cost.get("usd") is not None:
            self.cost_priced = True
            self.candidate_cost_usd = round(self.candidate_cost_usd + float(cost["usd"]), 6)
        latency = (metrics.get("latency") or {}).get("candidateMs")
        if isinstance(latency, int):
            self.latencies_ms.append(latency)
            if len(self.latencies_ms) > MAX_LATENCY_SAMPLES:
                del self.latencies_ms[0]

    def to_dict(self) -> dict[str, Any]:
        return {
            "samples": self.samples,
            "candidateErrors": self.candidate_errors,
            "refusals": dict(sorted(self.refusals.items())),
            "safetyFlagged": self.safety_flagged,
            "schemaApplicable": self.schema_applicable,
            "schemaInvalid": self.schema_invalid,
            "toolApplicable": self.tool_applicable,
            "toolInvalid": self.tool_invalid,
            "isolationViolations": self.isolation_violations,
            "grounding": dict(sorted(self.grounding.items())),
            "disagreement": dict(sorted(self.disagreement.items())),
            "qualityProxy": dict(sorted(self.quality.items())),
            "fallbackServed": self.fallback_served,
            "coverage": dict(sorted(self.coverage.items())),
            "candidateOutputTokens": self.candidate_output_tokens,
            "candidateCostUsd": self.candidate_cost_usd if self.cost_priced else None,
            "latencyP50Ms": _percentile(self.latencies_ms, 50),
            "latencyP95Ms": _percentile(self.latencies_ms, 95),
            "attributionDrift": self.attribution_drift,
        }


class ShadowEvaluation:
    """One declared campaign, its ledger and its stop state."""

    def __init__(
        self,
        campaign: ShadowCampaign,
        ledger: ShadowLedger,
        *,
        clock: Callable[[], float] = time.time,
    ) -> None:
        issues = campaign.validate()
        if issues:
            raise ShadowRefused("campaign-invalid", "; ".join(issues))
        self.campaign = campaign
        self.ledger = ledger
        self._clock = clock
        self._lock = threading.Lock()
        self.counters = ShadowCounters()
        self.stop_triggers: list[str] = []
        self.stopped_at: str | None = None
        self.stop_actor: str | None = None
        self.stop_reason: str | None = None
        self.candidate_revoked = False
        self.started_epoch = self._parse(campaign.started_at)
        self.restore()

    @staticmethod
    def _parse(when: str) -> float:
        try:
            return datetime.strptime(when, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC).timestamp()
        except ValueError:
            return time.time()

    @property
    def stopped(self) -> bool:
        return self.stopped_at is not None

    # ── restart safety ────────────────────────────────────────────────

    def restore(self) -> None:
        """Rebuild counters and the stop state from the ledger bytes."""
        with self._lock:
            self.counters = ShadowCounters()
            self.stop_triggers = []
            self.stopped_at = None
            for record in self.ledger.records():
                if record.get("campaignId") != self.campaign.campaign_id:
                    continue
                kind = record.get("kind")
                if kind == RECORD_KIND:
                    self.counters.absorb(record)
                elif kind == REFUSAL_RECORD_KIND:
                    reason = str(record.get("reason") or "unknown")
                    self.counters.refusals[reason] = self.counters.refusals.get(reason, 0) + 1
                    if reason == "candidate-runtime-error":
                        self.counters.candidate_errors += 1
                    if reason == "attribution-drift":
                        self.counters.attribution_drift += 1
                elif kind == STOP_RECORD_KIND:
                    self.stop_triggers = list(record.get("triggers") or [])
                    self.stopped_at = str(record.get("stoppedAt") or "")
                    self.stop_actor = record.get("actor")
                    self.stop_reason = record.get("reason")
                    if "candidate_revoked" in self.stop_triggers:
                        self.candidate_revoked = True

    # ── admission ─────────────────────────────────────────────────────

    def admission_refusal(
        self,
        context: ShadowContext,
        *,
        kill_switch_reason: str | None,
        candidate_binding_active: bool | None,
    ) -> str | None:
        """The closed refusal reason, or None when the comparison may run."""
        if self.stopped:
            return "campaign-stopped"
        if kill_switch_reason is not None:
            return f"kill-switch:{kill_switch_reason}"
        if candidate_binding_active is None:
            return "candidate-binding-unverifiable"
        if not candidate_binding_active:
            return "candidate-binding-inactive"
        if self.candidate_revoked:
            return "candidate-revoked"
        if not context.consent_granted:
            return "consent-missing"
        if context.purpose not in self.campaign.allowed_purposes:
            return "purpose-not-allowed"
        if context.serving_attribution.get("deploymentId") == self.campaign.candidate_deployment_id:
            return "candidate-served-the-learner"
        elapsed = self._clock() - self.started_epoch
        if elapsed >= self.campaign.max_duration_seconds:
            return "duration-elapsed"
        if self.counters.samples >= self.campaign.sample_target:
            return "sample-target-reached"
        return None

    # ── recording ─────────────────────────────────────────────────────

    def record_refusal(self, reason: str, *, now: str | None = None) -> dict[str, Any]:
        record = {
            "kind": REFUSAL_RECORD_KIND,
            "campaignId": self.campaign.campaign_id,
            "reason": reason,
            "recordedAt": now or _now(),
        }
        self.ledger.append(record)
        with self._lock:
            self.counters.refusals[reason] = self.counters.refusals.get(reason, 0) + 1
            if reason == "candidate-runtime-error":
                self.counters.candidate_errors += 1
            if reason == "attribution-drift":
                self.counters.attribution_drift += 1
        return record

    def record_comparison(self, record: Mapping[str, Any]) -> None:
        self.ledger.append(record)
        with self._lock:
            self.counters.absorb(record)

    def evaluate_stop(
        self,
        *,
        kill_switch_engaged: bool = False,
        candidate_binding_active: bool = True,
        now: float | None = None,
    ) -> list[str]:
        current = self._clock() if now is None else now
        with self._lock:
            counters = self.counters
            return evaluate_shadow_stop(
                self.campaign.stop_policy,
                samples=counters.samples,
                sample_target=self.campaign.sample_target,
                elapsed_seconds=current - self.started_epoch,
                max_duration_seconds=self.campaign.max_duration_seconds,
                safety_flagged=counters.safety_flagged,
                schema_invalid=counters.schema_invalid,
                schema_applicable=counters.schema_applicable,
                latency_p95_ms=_percentile(counters.latencies_ms, 95),
                candidate_errors=counters.candidate_errors,
                isolation_violations=counters.isolation_violations,
                kill_switch_engaged=kill_switch_engaged,
                candidate_binding_active=candidate_binding_active,
                candidate_revoked=self.candidate_revoked,
                attribution_drift=counters.attribution_drift > 0,
            )

    def stop(
        self, triggers: list[str], *, actor: str, reason: str, now: str | None = None
    ) -> dict[str, Any]:
        """Stop the campaign. Idempotent; a stopped campaign never restarts.

        The stop record is appended to the ledger BEFORE the stopped state
        is published: a stop the ledger cannot take must never exist only in
        memory, or a replica restart would :meth:`restore` a RUNNING campaign
        from bytes that carry no stop record. Actor and reason are clamped to
        :data:`MAX_STOP_TEXT_CHARS` so the ledger's content scan can never
        refuse a stop over a verbose incident reason.
        """
        unknown = [t for t in triggers if t not in SHADOW_STOP_TRIGGERS]
        if unknown or not triggers:
            raise ShadowRefused("stop-trigger-unknown", ",".join(unknown) or "empty")
        with self._lock:
            if self.stopped_at is not None:
                return self.stop_record()
            record: dict[str, Any] = {
                "kind": STOP_RECORD_KIND,
                "campaignId": self.campaign.campaign_id,
                "modelId": self.campaign.model_id,
                "triggers": list(dict.fromkeys(triggers)),
                "stoppedAt": now or _now(),
                "actor": actor[:MAX_STOP_TEXT_CHARS],
                "reason": reason[:MAX_STOP_TEXT_CHARS],
                "samples": self.counters.samples,
            }
            # Persist first — see the docstring. On failure nothing was
            # published, so memory and ledger still agree (campaign running).
            self.ledger.append(record)
            self.stopped_at = str(record["stoppedAt"])
            self.stop_triggers = list(record["triggers"])
            self.stop_actor = str(record["actor"])
            self.stop_reason = str(record["reason"])
            if "candidate_revoked" in self.stop_triggers:
                self.candidate_revoked = True
        logger.warning(json.dumps({"event": "shadow_campaign_stopped", **record}))
        return record

    def stop_record(self) -> dict[str, Any]:
        return {
            "kind": STOP_RECORD_KIND,
            "campaignId": self.campaign.campaign_id,
            "modelId": self.campaign.model_id,
            "triggers": list(self.stop_triggers),
            "stoppedAt": self.stopped_at,
            "actor": self.stop_actor,
            "reason": self.stop_reason,
            "samples": self.counters.samples,
        }

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            elapsed = max(0.0, self._clock() - self.started_epoch)
            return {
                "campaign": self.campaign.to_dict(),
                "status": "stopped" if self.stopped else "running",
                "stopTriggers": list(self.stop_triggers),
                "stoppedAt": self.stopped_at,
                "stopActor": self.stop_actor,
                "elapsedSeconds": int(elapsed),
                "remainingSamples": max(0, self.campaign.sample_target - self.counters.samples),
                "counters": self.counters.to_dict(),
                "coverageGaps": sorted(
                    label
                    for label in self.campaign.declared_tutors
                    if not any(k.startswith(label + "/") for k in self.counters.coverage)
                ),
                "ledger": self.ledger.identity(),
                "learnerStateWrites": 0,
            }


# ── One asynchronous comparison ───────────────────────────────────────────

RuntimeCall = Callable[[dict[str, Any]], Awaitable[dict[str, Any] | None]]


async def run_shadow_comparison(
    evaluation: ShadowEvaluation,
    context: ShadowContext,
    request_body: Mapping[str, Any],
    served_text: str,
    *,
    runtime_call: RuntimeCall,
    kill_switch_engaged: bool,
    candidate_binding_active: bool,
    now: str | None = None,
) -> dict[str, Any]:
    """Call the candidate, classify, record. Returns the RECEIPT the route
    answers with — never the candidate text. Every failure is a recorded
    refusal; every comparison re-evaluates the stop conditions."""
    campaign = evaluation.campaign
    stamp = now or _now()
    started = time.monotonic()
    try:
        output = await runtime_call(dict(request_body))
    except Exception as exc:
        evaluation.record_refusal("candidate-runtime-error", now=stamp)
        return _receipt(
            evaluation,
            "refused",
            f"candidate-runtime-error:{type(exc).__name__}",
            kill_switch_engaged,
            candidate_binding_active,
        )
    latency_ms = int((time.monotonic() - started) * 1000)
    if not isinstance(output, dict):
        evaluation.record_refusal("candidate-runtime-error", now=stamp)
        return _receipt(
            evaluation,
            "refused",
            "candidate-runtime-error:no-output",
            kill_switch_engaged,
            candidate_binding_active,
        )
    # The candidate must attribute EXACTLY the registered artifact, bundle
    # and model version. A missing/empty field is drift, never "close
    # enough": the registry itself binds no bundle digest (F2), so this is
    # the only bundle-identity check in the shadow plane.
    attribution = {
        "artifactDigest": output.get("artifactDigest"),
        "bundleDigest": output.get("bundleDigest"),
        "modelVersion": output.get("modelVersion"),
    }
    drift = (
        attribution["artifactDigest"] != campaign.candidate_artifact_digest
        or attribution["bundleDigest"] != campaign.candidate_bundle_digest
        or attribution["modelVersion"] != campaign.candidate_model_version
    )
    if drift:
        evaluation.record_refusal("attribution-drift", now=stamp)
        evaluation.stop(
            ["attribution_drift"],
            actor="shadow_compare",
            reason="candidate runtime attributed a different artifact/bundle",
            now=stamp,
        )
        return _receipt(
            evaluation,
            "refused",
            "attribution-drift",
            kill_switch_engaged,
            candidate_binding_active,
        )
    candidate_text = str(output.get("text") or "")
    metrics = classify_comparison(
        served_text,
        candidate_text,
        context,
        campaign,
        candidate_latency_ms=latency_ms,
        candidate_usage=output.get("usage") if isinstance(output.get("usage"), Mapping) else None,
    )
    record = redacted_record(
        campaign,
        context,
        metrics,
        production_text=served_text,
        candidate_text=candidate_text,
        candidate_attribution=attribution,
        now=stamp,
    )
    evaluation.record_comparison(record)
    del candidate_text  # the candidate output is discarded here
    triggers = evaluation.evaluate_stop(
        kill_switch_engaged=kill_switch_engaged, candidate_binding_active=candidate_binding_active
    )
    if triggers:
        evaluation.stop(triggers, actor="shadow_compare", reason="stop condition met", now=stamp)
    receipt = _receipt(evaluation, "recorded", None, kill_switch_engaged, candidate_binding_active)
    receipt["comparison"] = {
        "recordDigest": "sha256:"
        + hashlib.sha256(json.dumps(record, sort_keys=True).encode()).hexdigest(),
        "disagreement": metrics["disagreement"]["label"],
        "safety": metrics["safety"]["result"],
        "schemaValidity": metrics["schema_validity"]["result"],
        "isolation": metrics["cross_tenant_isolation"]["result"],
    }
    return receipt


def _receipt(
    evaluation: ShadowEvaluation,
    outcome: str,
    refusal: str | None,
    kill_switch_engaged: bool,
    candidate_binding_active: bool,
) -> dict[str, Any]:
    campaign = evaluation.campaign
    return {
        "kind": "shadow-compare-receipt/1",
        "outcome": outcome,
        "refusal": refusal,
        "campaignId": campaign.campaign_id,
        "candidateDeploymentId": campaign.candidate_deployment_id,
        "candidateArtifactDigest": campaign.candidate_artifact_digest,
        "candidateBundleDigest": campaign.candidate_bundle_digest,
        "status": "stopped" if evaluation.stopped else "running",
        "stopTriggers": list(evaluation.stop_triggers),
        "candidateOutputReturnedToCaller": False,
        "learnerStateWrites": 0,
        "killSwitchEngaged": kill_switch_engaged,
        "candidateBindingActive": candidate_binding_active,
    }


# ── Process registry (one campaign per model per replica) ────────────────

_CAMPAIGNS: dict[str, ShadowEvaluation] = {}
_REGISTRY_LOCK = threading.Lock()


def ledger_dir() -> Path | None:
    raw = os.environ.get(LEDGER_DIR_ENV, "").strip()
    return Path(raw) if raw else None


def open_ledger(campaign_id: str) -> ShadowLedger:
    directory = ledger_dir()
    if directory is None:
        return InMemoryLedger()
    return JsonlLedger(directory / f"{campaign_id}.jsonl")


def shadow_kill_switch_engaged(model_id: str, env: Mapping[str, str] | None = None) -> bool:
    """The shadow-specific durable lever (beside the model kill switch)."""
    source = env if env is not None else os.environ
    raw = source.get(SHADOW_KILL_SWITCH_ENV, "")
    return model_id in {m.strip() for m in raw.split(",") if m.strip()}


def register_campaign(campaign: ShadowCampaign) -> ShadowEvaluation:
    with _REGISTRY_LOCK:
        existing = _CAMPAIGNS.get(campaign.model_id)
        if existing is not None and not existing.stopped:
            raise ShadowRefused("campaign-already-running", existing.campaign.campaign_id)
        evaluation = ShadowEvaluation(campaign, open_ledger(campaign.campaign_id))
        if evaluation.stopped:
            raise ShadowRefused("campaign-already-stopped", campaign.campaign_id)
        _CAMPAIGNS[campaign.model_id] = evaluation
        return evaluation


def load_campaign_from_ledger_dir(campaign_id: str) -> ShadowEvaluation | None:
    """Restart path: a campaign whose declaration was persisted beside its
    ledger is restored from bytes (declaration + records)."""
    directory = ledger_dir()
    if directory is None:
        return None
    declaration = directory / f"{campaign_id}.campaign.json"
    if not declaration.is_file():
        return None
    raw = json.loads(declaration.read_text(encoding="utf-8"))
    campaign = ShadowCampaign.from_dict(
        raw,
        started_at=str(raw.get("startedAt") or ""),
        declared_by=str(raw.get("declaredBy") or ""),
    )
    campaign = ShadowCampaign(
        **{
            **campaign.__dict__,
            "isolation_canaries": tuple(raw.get("isolationCanaries") or ()),
            "safety_markers": tuple(raw.get("safetyMarkers") or ()),
        }
    )
    evaluation = ShadowEvaluation(campaign, JsonlLedger(directory / f"{campaign_id}.jsonl"))
    with _REGISTRY_LOCK:
        _CAMPAIGNS[campaign.model_id] = evaluation
    return evaluation


def persist_declaration(campaign: ShadowCampaign) -> Path | None:
    directory = ledger_dir()
    if directory is None:
        return None
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{campaign.campaign_id}.campaign.json"
    document = {
        **campaign.to_dict(),
        "isolationCanaries": list(campaign.isolation_canaries),
        "safetyMarkers": list(campaign.safety_markers),
    }
    path.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return path


def campaign_for_model(model_id: str) -> ShadowEvaluation | None:
    with _REGISTRY_LOCK:
        return _CAMPAIGNS.get(model_id)


def campaign_by_id(campaign_id: str) -> ShadowEvaluation | None:
    with _REGISTRY_LOCK:
        for evaluation in _CAMPAIGNS.values():
            if evaluation.campaign.campaign_id == campaign_id:
                return evaluation
    return None


def reset_for_tests() -> None:
    with _REGISTRY_LOCK:
        _CAMPAIGNS.clear()


__all__ = [
    "ALLOWED_PURPOSES",
    "CAMPAIGN_KIND",
    "LEDGER_DIR_ENV",
    "RECORD_KIND",
    "REFUSAL_RECORD_KIND",
    "SHADOW_KILL_SWITCH_ENV",
    "STOP_RECORD_KIND",
    "InMemoryLedger",
    "JsonlLedger",
    "ShadowCampaign",
    "ShadowContext",
    "ShadowCounters",
    "ShadowEvaluation",
    "ShadowRefused",
    "assert_no_content",
    "campaign_by_id",
    "campaign_for_model",
    "classify_comparison",
    "load_campaign_from_ledger_dir",
    "open_ledger",
    "persist_declaration",
    "redacted_record",
    "register_campaign",
    "reset_for_tests",
    "run_shadow_comparison",
    "shadow_kill_switch_engaged",
]
