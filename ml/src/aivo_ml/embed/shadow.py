"""Shadow-comparison contract between ``aivo-embed`` and the curriculum
retrieval owner (CC-31).

The repository has no ``search-svc``. Curriculum retrieval is owned by
``curriculum-svc`` (``/lookup`` and the CC-26 crosswalk candidate
generator, whose embedding hook is defined and DISABLED until a model is
approved). This module is the seam: the owner keeps serving its
deterministic result, the shadow ranks the same query against the
``aivo-embed`` index, and ONLY a redacted comparison record leaves —
a keyed query hash, closed-vocabulary reason codes and comparison
metrics. No learner text, no identifiers, no ranked content.

Honesty rules (every one tested):

  * the shadow NEVER returns its ranking to the caller — the record is
    the only output, so no code path lets the shadow serve;
  * without a hash key the shadow ABSTAINS (recorded as such); with the
    kill switch (``AIVO_EMBED_SHADOW=off``) it abstains too;
  * a shadow exception is invisible to the served decision: the record
    says ``shadow_error`` and carries no traceback text;
  * :func:`assert_redacted` refuses a record with any content key, any
    PII / learner-identifier pattern, any private-holdout marker or any
    forbidden identifier key — and every emitted record passes it.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import time
from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass, field
from typing import Any

from aivo_ml.corpus.release_gates import LEARNER_IDENTIFIER_PATTERNS
from aivo_ml.corpus.scanners import PII_PATTERNS
from aivo_ml.embed import EMBED_MODEL_ID
from aivo_ml.embed.evaluate import Retriever, kendall_tau, overlap_at_k
from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.evals.holdouts import holdout_marker_hits

SHADOW_SCHEMA = "aivo.embed-shadow-comparison/1"
SHADOW_VERSION = "1.0.0"
KILL_SWITCH_ENV = "AIVO_EMBED_SHADOW"
HASH_KEY_ENV_RE = re.compile(r"^AIVO_EMBED_SHADOW_HASH_KEY_V(\d+)$")

REASON_CODES: tuple[str, ...] = (
    "agree_top1",
    "disagree_top1",
    "low_overlap",
    "shadow_empty",
    "baseline_empty",
    "shadow_error",
    "abstained_no_hash_key",
    "abstained_kill_switch",
    "multilingual_query",
)
OUTCOMES: tuple[str, ...] = ("compared", "abstained", "error")
SERVED_BY = "baseline"

#: Keys that must never appear in a shadow record (identifiers and raw
#: text), on top of the house content-field list.
FORBIDDEN_KEYS: frozenset[str] = frozenset(
    {
        "query",
        "queryText",
        "text",
        "anchor",
        "positive",
        "learnerId",
        "learner_id",
        "studentId",
        "student_id",
        "tenantId",
        "tenant_id",
        "userId",
        "user_id",
        "sessionId",
        "session_id",
        "email",
        "name",
        "familyId",
        "schoolId",
        "districtId",
        "ranking",
        "results",
        "entries",
    }
)
_HASH_RE = re.compile(r"^hmac-sha256:v\d+:[0-9a-f]{64}$")
_LOW_OVERLAP = 0.5


class ShadowRecordRefused(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("shadow record refused: " + "; ".join(issues))
        self.issues = list(issues)


@dataclass(frozen=True)
class ShadowHashKey:
    version: int
    key: str


def hash_key_from_env(env: Mapping[str, str] | None = None) -> ShadowHashKey | None:
    source = env if env is not None else dict(os.environ)
    found: dict[int, str] = {}
    for name, value in source.items():
        match = HASH_KEY_ENV_RE.match(name)
        if match and value:
            found[int(match.group(1))] = value
    if not found:
        return None
    version = max(found)
    return ShadowHashKey(version=version, key=found[version])


def query_hash(text: str, key: ShadowHashKey) -> str:
    """Keyed HMAC over the whitespace/case-folded query. Without the key
    the hash cannot be recomputed, so a short query is not reversible by
    dictionary attack from the log alone."""
    folded = " ".join((text or "").casefold().split())
    mac = hmac.new(key.key.encode("utf-8"), folded.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"hmac-sha256:v{key.version}:{mac}"


@dataclass
class ShadowComparison:
    schema: str = SHADOW_SCHEMA
    version: str = SHADOW_VERSION
    outcome: str = "abstained"
    query_hash: str | None = None
    query_language: str | None = None
    k: int = 5
    served_by: str = SERVED_BY
    baseline_version: str = ""
    shadow_model_id: str = EMBED_MODEL_ID
    shadow_artifact_digest: str | None = None
    shadow_index_digest: str | None = None
    reason_codes: list[str] = field(default_factory=list)
    metrics: dict[str, float | int | None] = field(default_factory=dict)
    recorded_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def assert_redacted(record: Mapping[str, Any]) -> None:
    """Refuse a record that carries content, identifiers, PII or holdout
    markers anywhere (any depth)."""
    issues: list[str] = []
    issues.extend(f"content-field:{p}" for p in content_field_leaks(dict(record)))
    stack: list[tuple[str, Any]] = [("$", record)]
    while stack:
        path, current = stack.pop()
        if isinstance(current, Mapping):
            for key, value in current.items():
                if str(key) in FORBIDDEN_KEYS:
                    issues.append(f"forbidden-key:{path}.{key}")
                stack.append((f"{path}.{key}", value))
        elif isinstance(current, (list, tuple)):
            stack.extend((f"{path}[{i}]", v) for i, v in enumerate(current))
        elif isinstance(current, str):
            if holdout_marker_hits(current):
                issues.append(f"holdout-marker:{path}")
            for name, pattern in (*PII_PATTERNS, *LEARNER_IDENTIFIER_PATTERNS):
                if pattern.search(current):
                    issues.append(f"pii:{name}:{path}")
            if len(current.split()) > 12 and not _HASH_RE.match(current):
                issues.append(f"free-text:{path}")
    if issues:
        raise ShadowRecordRefused(sorted(dict.fromkeys(issues)))


def validate_record(record: Mapping[str, Any]) -> list[str]:
    """Structural issues with a record (closed vocabularies, hash shape,
    served_by, redaction)."""
    issues: list[str] = []
    if record.get("schema") != SHADOW_SCHEMA:
        issues.append(f"schema:{record.get('schema')!r}")
    if record.get("outcome") not in OUTCOMES:
        issues.append(f"outcome:{record.get('outcome')!r}")
    if record.get("served_by") != SERVED_BY:
        issues.append("served_by-must-be-baseline")
    codes = record.get("reason_codes") or []
    if not isinstance(codes, list) or not codes:
        issues.append("reason_codes-empty")
    else:
        issues.extend(f"reason-code-unknown:{c}" for c in codes if c not in REASON_CODES)
    qh = record.get("query_hash")
    if record.get("outcome") == "compared":
        if not isinstance(qh, str) or not _HASH_RE.match(qh):
            issues.append("query_hash-invalid")
        if not record.get("shadow_artifact_digest") or not record.get("shadow_index_digest"):
            issues.append("shadow-digests-missing")
    elif qh is not None:
        issues.append("query_hash-present-on-non-compared-record")
    try:
        assert_redacted(record)
    except ShadowRecordRefused as exc:
        issues.extend(exc.issues)
    return issues


class ShadowRunner:
    """Compares the owner's baseline ranking with the shadow ranking and
    emits ONLY the redacted record. The baseline ranking is the owner's
    to serve; this class never returns the shadow's."""

    def __init__(
        self,
        baseline: Retriever,
        shadow: Retriever | None,
        *,
        shadow_artifact_digest: str | None,
        shadow_index_digest: str | None,
        hash_key: ShadowHashKey | None,
        env: Mapping[str, str] | None = None,
        k: int = 5,
    ) -> None:
        self.baseline = baseline
        self.shadow = shadow
        self.shadow_artifact_digest = shadow_artifact_digest
        self.shadow_index_digest = shadow_index_digest
        self.hash_key = hash_key
        self.env = dict(env) if env is not None else dict(os.environ)
        self.k = k

    @property
    def enabled(self) -> bool:
        return (self.env.get(KILL_SWITCH_ENV, "") or "").strip().lower() != "off"

    def compare(
        self, query_text: str, query_language: str | None = None, *, now: str = ""
    ) -> ShadowComparison:
        record = ShadowComparison(
            k=self.k,
            baseline_version=self.baseline.version,
            query_language=query_language,
            recorded_at=now,
        )
        if not self.enabled:
            record.outcome = "abstained"
            record.reason_codes = ["abstained_kill_switch"]
            return self._emit(record)
        if self.hash_key is None:
            record.outcome = "abstained"
            record.reason_codes = ["abstained_no_hash_key"]
            return self._emit(record)
        record.query_hash = query_hash(query_text, self.hash_key)
        record.shadow_artifact_digest = self.shadow_artifact_digest
        record.shadow_index_digest = self.shadow_index_digest
        start = time.perf_counter()
        baseline_ranked = [d for d, _ in self.baseline.rank(query_text, self.k)]
        baseline_ms = (time.perf_counter() - start) * 1000.0
        try:
            if self.shadow is None:
                raise RuntimeError("no shadow retriever")
            start = time.perf_counter()
            shadow_ranked = [d for d, _ in self.shadow.rank(query_text, self.k)]
            shadow_ms = (time.perf_counter() - start) * 1000.0
        except Exception:  # a shadow failure must be invisible to the caller
            record.outcome = "error"
            record.reason_codes = ["shadow_error"]
            record.query_hash = None  # a hash is only recorded for a completed comparison
            record.metrics = {"baseline_latency_ms": round(baseline_ms, 4)}
            return self._emit(record)
        codes: list[str] = []
        if not baseline_ranked:
            codes.append("baseline_empty")
        if not shadow_ranked:
            codes.append("shadow_empty")
        if baseline_ranked and shadow_ranked:
            codes.append(
                "agree_top1" if baseline_ranked[0] == shadow_ranked[0] else "disagree_top1"
            )
        overlap = overlap_at_k(baseline_ranked, shadow_ranked, self.k)
        if overlap < _LOW_OVERLAP:
            codes.append("low_overlap")
        if query_language and baseline_ranked and self.shadow is not None:
            # A language-tagged query is flagged so the metrics can be
            # sliced; nothing about the language is inferred from text.
            codes.append("multilingual_query") if query_language not in ("en",) else None
        record.outcome = "compared"
        record.reason_codes = [c for c in codes if c]
        record.metrics = {
            "overlap_at_k": round(overlap, 6),
            "top1_agreement": 1
            if (baseline_ranked and shadow_ranked and baseline_ranked[0] == shadow_ranked[0])
            else 0,
            "kendall_tau": kendall_tau(baseline_ranked, shadow_ranked),
            "baseline_count": len(baseline_ranked),
            "shadow_count": len(shadow_ranked),
            "baseline_latency_ms": round(baseline_ms, 4),
            "shadow_latency_ms": round(shadow_ms, 4),
        }
        return self._emit(record)

    @staticmethod
    def _emit(record: ShadowComparison) -> ShadowComparison:
        issues = validate_record(record.to_dict())
        if issues:
            raise ShadowRecordRefused(issues)
        return record


def log_line(record: ShadowComparison) -> str:
    """The ONLY serialisation for logs: validated, redacted, canonical."""
    doc = record.to_dict()
    issues = validate_record(doc)
    if issues:
        raise ShadowRecordRefused(issues)
    return json.dumps(doc, sort_keys=True, separators=(",", ":"))
