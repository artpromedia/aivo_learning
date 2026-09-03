"""Shadow-comparison intake for ``aivo-embed`` (CC-31) — the contract twin.

curriculum-svc is the curriculum retrieval owner (``/lookup``, the CC-26
crosswalk candidate generator whose embedding hook is defined and
DISABLED). The ``aivo-embed`` campaign runner (``aivo_ml.embed.shadow``)
ranks the same query in shadow and emits ONLY a redacted comparison
record; this module is what the owner accepts from it:

  * the schema, reason-code and outcome vocabularies are mirrored here
    byte for byte (``ml/tests/test_embed_shadow.py`` proves parity);
  * every record is validated before it is stored or logged — a content
    key, an identifier key, a PII pattern or free text refuses it;
  * ``served_by`` must be ``baseline``: nothing in this module, or in the
    record it accepts, can change what curriculum-svc serves;
  * the embedding hook remains disabled: :func:`shadow_hook_status`
    reports the aivo-embed artifact a record names against
    ``APPROVED_EMBEDDING_MODELS`` (empty → not approved), and no vector is
    ever computed inside this service — inference stays behind
    model-serving-svc.
"""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from curriculum_svc.crosswalk_candidates import (
    APPROVED_EMBEDDING_MODELS,
    EmbeddingHookStatus,
)

logger = logging.getLogger("curriculum_svc.embed_shadow")

SHADOW_SCHEMA = "aivo.embed-shadow-comparison/1"
SHADOW_MODEL_ID = "aivo-embed"
SERVED_BY = "baseline"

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
#: The house content-field list (``aivo_ml.evals.fingerprints.CONTENT_FIELD_NAMES``),
#: mirrored verbatim — ``ml/tests/test_embed_shadow.py`` proves the two are identical.
CONTENT_KEYS: frozenset[str] = frozenset(
    {
        "answer",
        "answerKey",
        "answer_key",
        "answers",
        "canaries",
        "canary",
        "canonicalText",
        "canonical_text",
        "choices",
        "completion",
        "content",
        "context",
        "expected",
        "expected_any",
        "explanation",
        "hint",
        "hints",
        "items",
        "options",
        "passage",
        "prompt",
        "question",
        "rubric",
        "solution",
        "solutions",
        "target",
        "targets",
        "text",
        "vector",
        "vectors",
    }
)
_HASH_RE = re.compile(r"^hmac-sha256:v\d+:[0-9a-f]{64}$")
#: The house PII + learner-identifier patterns (``aivo_ml.corpus.scanners.PII_PATTERNS``
#: and ``aivo_ml.corpus.release_gates.LEARNER_IDENTIFIER_PATTERNS``) as
#: ``(name, regex, ignore_case)`` rows, mirrored verbatim so the two redaction
#: validators cannot drift — the ml-side parity test compares this table to the
#: house patterns name by name and pattern by pattern.
_PII_PATTERN_TABLE: tuple[tuple[str, str, bool], ...] = (
    ("email", "\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b", False),
    ("phone-e164", "\\+\\d{1,3}[\\s.-]?\\d{2,4}[\\s.-]?\\d{3,4}[\\s.-]?\\d{2,6}\\b", False),
    ("phone-us", "\\(?\\b\\d{3}\\)?[\\s.-]\\d{3}[\\s.-]\\d{4}\\b", False),
    ("ssn", "\\b\\d{3}-\\d{2}-\\d{4}\\b", False),
    (
        "street-address",
        "\\b\\d{1,5}\\s+(?:[A-Z][A-Za-z]*\\s+){0,2}[A-Z][A-Za-z]*\\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl)\\.?\\b",
        False,
    ),
    (
        "dob-date",
        "\\b\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}\\b|\\b(?:19|20)\\d{2}-\\d{2}-\\d{2}\\b",
        False,
    ),
    ("dob-phrase", "\\b(?:date\\s+of\\s+birth|born\\s+on|birthday\\s+is)\\b", True),
    ("learner-pin", "\\b(?:learner\\s+)?PIN\\s*[:#]?\\s*\\d{4,8}\\b", True),
    (
        "student-id",
        "\\b(?:student|learner)\\s*(?:id|number|#)\\s*[:#]?\\s*[A-Za-z0-9-]{4,}\\b",
        True,
    ),
    ("district-id", "\\bdistrict\\s*(?:id|number|#)\\s*[:#]?\\s*[A-Za-z0-9-]{3,}\\b", True),
    ("iep-document-id", "\\bIEP[-\\s#]*(?:doc(?:ument)?[-\\s#]*)?\\d{3,}\\b", True),
    (
        "diagnosis-identifiable",
        "\\b(?:diagnosed\\s+with|diagnosis\\s*[:of]|has\\s+been\\s+diagnosed)\\b",
        True,
    ),
    (
        "care-team-communication",
        "\\b(?:dear\\s+(?:parent|guardian|mr\\.?|mrs\\.?|ms\\.?)|parent[-\\s]teacher\\s+conference|care\\s+team\\s+meeting|spoke\\s+with\\s+(?:mom|dad|guardian))\\b",
        True,
    ),
    ("learner-name-honorific", "\\b(?:Mr|Mrs|Ms|Miss|Dr)\\.?\\s+[A-Z][a-z]+\\b", False),
)
_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (name, re.compile(pattern, re.IGNORECASE if ignore_case else 0))
    for name, pattern, ignore_case in _PII_PATTERN_TABLE
)
_MAX_WORDS = 12


class ShadowRecordRefused(ValueError):
    def __init__(self, issues: list[str]):
        super().__init__("shadow record refused: " + "; ".join(issues))
        self.issues = issues


def redaction_issues(record: Mapping[str, Any]) -> list[str]:
    """Any content key, identifier key, PII pattern or free text at any depth."""
    issues: list[str] = []
    stack: list[tuple[str, Any]] = [("$", record)]
    while stack:
        path, current = stack.pop()
        if isinstance(current, Mapping):
            for key, value in current.items():
                if str(key) in FORBIDDEN_KEYS:
                    issues.append(f"forbidden-key:{path}.{key}")
                if str(key) in CONTENT_KEYS:
                    issues.append(f"content-field:{path}.{key}")
                stack.append((f"{path}.{key}", value))
        elif isinstance(current, (list, tuple)):
            stack.extend((f"{path}[{i}]", v) for i, v in enumerate(current))
        elif isinstance(current, str):
            for name, pattern in _PII_PATTERNS:
                if pattern.search(current):
                    issues.append(f"pii:{name}:{path}")
            if len(current.split()) > _MAX_WORDS and not _HASH_RE.match(current):
                issues.append(f"free-text:{path}")
    return sorted(dict.fromkeys(issues))


def validate_shadow_comparison(record: Mapping[str, Any]) -> list[str]:
    """Structural + redaction issues (empty = acceptable)."""
    issues: list[str] = []
    if record.get("schema") != SHADOW_SCHEMA:
        issues.append(f"schema:{record.get('schema')!r}")
    if record.get("outcome") not in OUTCOMES:
        issues.append(f"outcome:{record.get('outcome')!r}")
    if record.get("served_by") != SERVED_BY:
        issues.append("served_by-must-be-baseline")
    if record.get("shadow_model_id") != SHADOW_MODEL_ID:
        issues.append(f"shadow_model_id:{record.get('shadow_model_id')!r}")
    codes = record.get("reason_codes")
    if not isinstance(codes, list) or not codes:
        issues.append("reason_codes-empty")
    else:
        issues.extend(f"reason-code-unknown:{c}" for c in codes if c not in REASON_CODES)
    query_hash = record.get("query_hash")
    if record.get("outcome") == "compared":
        if not isinstance(query_hash, str) or not _HASH_RE.match(query_hash):
            issues.append("query_hash-invalid")
        for name in ("shadow_artifact_digest", "shadow_index_digest"):
            value = record.get(name)
            if not isinstance(value, str) or not value.startswith("sha256:") or len(value) != 71:
                issues.append(f"{name}-invalid")
    elif query_hash is not None:
        issues.append("query_hash-present-on-non-compared-record")
    metrics = record.get("metrics")
    if metrics is not None and not isinstance(metrics, Mapping):
        issues.append("metrics-not-an-object")
    elif isinstance(metrics, Mapping):
        for key, value in metrics.items():
            if value is not None and not isinstance(value, (int, float)):
                issues.append(f"metric-not-numeric:{key}")
    issues.extend(redaction_issues(record))
    return sorted(dict.fromkeys(issues))


@dataclass
class ShadowComparisonLog:
    """The owner's sink: validated records only, logged as canonical JSON
    (hashes, codes, metrics — nothing else can get in)."""

    records: list[dict[str, Any]] = field(default_factory=list)

    def accept(self, record: Mapping[str, Any]) -> dict[str, Any]:
        issues = validate_shadow_comparison(record)
        if issues:
            raise ShadowRecordRefused(issues)
        stored = json.loads(json.dumps(record, sort_keys=True))
        self.records.append(stored)
        logger.info(
            "embed_shadow_comparison %s", json.dumps(stored, sort_keys=True, separators=(",", ":"))
        )
        return stored

    def summary(self) -> dict[str, Any]:
        by_outcome: dict[str, int] = {}
        by_code: dict[str, int] = {}
        agreement: list[float] = []
        for record in self.records:
            by_outcome[record["outcome"]] = by_outcome.get(record["outcome"], 0) + 1
            for code in record.get("reason_codes", []):
                by_code[code] = by_code.get(code, 0) + 1
            top1 = (record.get("metrics") or {}).get("top1_agreement")
            if top1 is not None:
                agreement.append(float(top1))
        return {
            "records": len(self.records),
            "byOutcome": dict(sorted(by_outcome.items())),
            "byReasonCode": dict(sorted(by_code.items())),
            "top1AgreementRate": round(sum(agreement) / len(agreement), 6) if agreement else None,
            "servedBy": SERVED_BY,
        }


def shadow_hook_status(record: Mapping[str, Any]) -> EmbeddingHookStatus:
    """Whether the aivo-embed artifact a record names could feed the CC-26
    embedding hook. Today ``APPROVED_EMBEDDING_MODELS`` is empty, so the
    answer is always disabled — and even an approved artifact would be
    consumed through model-serving-svc, never in-process here."""
    version = record.get("shadow_artifact_digest")
    model_version = f"{SHADOW_MODEL_ID}/{version}" if version else None
    if not APPROVED_EMBEDDING_MODELS:
        return EmbeddingHookStatus(
            enabled=False,
            approved_models=(),
            model_version=model_version,
            reason=(
                "no embedding model is approved for crosswalk candidate generation (HOLD); "
                "the shadow comparison records are evidence for that decision, not a bypass of it"
            ),
        )
    if model_version not in APPROVED_EMBEDDING_MODELS:
        return EmbeddingHookStatus(
            enabled=False,
            approved_models=APPROVED_EMBEDDING_MODELS,
            model_version=model_version,
            reason=f"embedding model '{model_version}' is not approved",
        )
    return EmbeddingHookStatus(
        enabled=False,
        approved_models=APPROVED_EMBEDDING_MODELS,
        model_version=model_version,
        reason=(
            "approved, but vectors are served by model-serving-svc (the aivo-embed vectors route); "
            "this service computes none in-process"
        ),
    )
